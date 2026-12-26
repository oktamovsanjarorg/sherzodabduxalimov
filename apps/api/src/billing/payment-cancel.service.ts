import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma } from "@onatili/db";
import { DEFAULT_REVOKE_REASON, formatSum, revokeNote } from "@onatili/shared";
import { NotifyService } from "../notify/notify.service";
import { esc } from "../notify/telegram";
import { PrismaService } from "../prisma/prisma.service";
import { GroupReceiptService } from "./group-receipt.service";

type Tx = Prisma.TransactionClient;
const include = { plan: { select: { name: true } }, user: { select: { telegramId: true } } } satisfies Prisma.PaymentInclude;
type Paid = Prisma.PaymentGetPayload<{ include: typeof include }>;

/**
 * Ilovadagi to'lov (chek yoki qo'lda berilgan obuna) va obunani bekor qilish. Hech narsa o'chirilmaydi: to'lov tarixda
 * «bekor qilingan» bo'lib qoladi, obuna CANCELLED. Guruhning oylik to'lovlari — offline-mark.service.ts
 */
@Injectable()
export class PaymentCancelService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notify: NotifyService,
    private readonly groupReceipt: GroupReceiptService,
  ) {}

  /** Tasdiqlangan to'lovni bekor qiladi: obunasi yopiladi, tekshirilmagan esse navbatdan chiqadi, guruh oyligi belgisi olinadi */
  async revoke(actorId: string, id: string, reason: string) {
    const p = await this.withdraw(id, { status: "REJECTED", reviewedById: actorId, reviewNote: revokeNote(reason) });
    if (p.isGroupFee) await this.groupReceipt.revoke(actorId, p);
    await this.audit(actorId, "payment.revoke", id, { reason, subscriptionId: p.subscriptionId, essayId: p.essayId });
    // «Tasdiqlandi» xabari hali ketmagan bo'lsa u ham, «bekor qilindi» ham yuborilmaydi: o'quvchi hech narsa bilmaydi
    if (!(await this.notify.release(`pay:${id}`)))
      await this.tell(p, "Toʻlov bekor qilindi", `Sabab: ${esc(reason)}\n\nSavol boʻlsa, ustozga murojaat qiling.`);
    return { ok: true };
  }

  /** «Qaytarish»: chek yana tasdiq kutadi, qo'lda yozilgan pul esa bekor bo'ladi (qayta yozilsa yangi yozuv) */
  async undo(actorId: string, id: string) {
    const was = await this.prisma.payment.findUnique({ where: { id }, select: { receiptUrl: true } });
    if (!was) throw new NotFoundException("Toʻlov topilmadi");
    if (!was.receiptUrl) return this.revoke(actorId, id, DEFAULT_REVOKE_REASON);
    const p = await this.withdraw(id, { status: "PENDING", reviewedById: null, reviewNote: null, subscriptionId: null });
    if (p.isGroupFee) {
      await this.groupReceipt.revoke(actorId, p);
      await this.prisma.payment.update({ where: { id }, data: { offlineMonth: null } });
    }
    await this.audit(actorId, "payment.undo", id, { subscriptionId: p.subscriptionId, essayId: p.essayId });
    if (!(await this.notify.release(`pay:${id}`))) await this.tell(p, "Toʻlov hali tasdiqlanmadi", "Ustoz chekni qayta koʻrib chiqadi.");
    return { ok: true };
  }

  /**
   * Obunani bekor qiladi. Qo'lda yozilgan puli ham birga bekor bo'ladi: aks holda tushumda yo'q pul turadi.
   * Haqiqiy chek bilan ochilgan bo'lsa puli faqat `money` bilan
   */
  async cancelSubscription(actorId: string, id: string, money: boolean) {
    const pay = await this.prisma.payment.findUnique({ where: { subscriptionId: id }, select: { id: true, status: true, receiptUrl: true } });
    const withMoney = pay?.status === "APPROVED" && (money || !pay.receiptUrl);
    if (pay && withMoney) await this.revoke(actorId, pay.id, DEFAULT_REVOKE_REASON);
    else
      await this.prisma.$transaction(async (tx) => {
        if (!(await this.closeSub(tx, id))) throw new NotFoundException("Faol obuna topilmadi");
      });
    await this.prisma.auditLog.create({ data: { actorId, action: "subscription.cancel", entity: "Subscription", entityId: id, meta: { money: withMoney } } });
    return { ok: true, money: withMoney };
  }

  /** Tasdiqlangan holatdan chiqarish: ikki marta bosilsa ham bir marta */
  private withdraw(id: string, data: Prisma.PaymentUncheckedUpdateManyInput): Promise<Paid> {
    return this.prisma.$transaction(async (tx) => {
      const p = await tx.payment.findUnique({ where: { id }, include });
      if (!p) throw new NotFoundException("Toʻlov topilmadi");
      const { count } = await tx.payment.updateMany({ where: { id, status: "APPROVED" }, data });
      if (!count) throw new ConflictException("Faqat tasdiqlangan toʻlovni bekor qilish mumkin");
      if (p.subscriptionId) await this.closeSub(tx, p.subscriptionId);
      if (p.essayId) await tx.essay.updateMany({ where: { id: p.essayId, status: "SUBMITTED" }, data: { status: "AWAITING_PAYMENT" } });
      return p;
    });
  }

  /**
   * Obunani yopadi. Undan keyin navbatda turgan (uzaytirilgan, to'langan) obunalar bekor qilingan qismning qolgan muddatiga
   * oldinga suriladi: aks holda o'quvchi to'lagan obunasi boshlanguncha kirolmay qoladi. Faol obuna bo'lmasa false.
   */
  private async closeSub(tx: Tx, id: string) {
    const sub = await tx.subscription.findUnique({ where: { id } });
    if (!sub || sub.status !== "ACTIVE") return false;
    await tx.subscription.update({ where: { id }, data: { status: "CANCELLED" } });
    const shift = sub.endsAt.getTime() - Math.max(sub.startsAt.getTime(), Date.now());
    if (shift <= 0) return true;
    const later = await tx.subscription.findMany({ where: { userId: sub.userId, status: "ACTIVE", id: { not: id }, startsAt: { gte: sub.endsAt } } });
    for (const l of later)
      await tx.subscription.update({
        where: { id: l.id },
        data: { startsAt: new Date(l.startsAt.getTime() - shift), endsAt: new Date(l.endsAt.getTime() - shift) },
      });
    return true;
  }

  private tell(p: Paid, title: string, tail: string) {
    const what = p.plan ? esc(p.plan.name) : p.isGroupFee ? "Oylik toʻlov" : "Esse tekshiruvi";
    return this.notify.sendApp(p.user.telegramId, `↩️ <b>${title}</b>\n${what} · ${formatSum(p.amountUzs)} soʻm\n${tail}`, "/subscribe", "Toʻlov va obuna");
  }

  private audit(actorId: string, action: string, id: string, meta: Prisma.InputJsonObject) {
    return this.prisma.auditLog.create({ data: { actorId, action, entity: "Payment", entityId: id, meta } });
  }
}
