import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma } from "@onatili/db";
import { formatSum, periodLabel, type RestKind, tashkentToday } from "@onatili/shared";
import { fullName } from "../common/full-name";
import { NotifyService } from "../notify/notify.service";
import { esc } from "../notify/telegram";
import { PrismaService } from "../prisma/prisma.service";
import { reopenChatReceipt } from "./chat-receipt-link";
import { defaultMonthlyFee } from "./fee";
import { paymentRest } from "./offline-money";
import { trashPart } from "./offline-part-trash";
import { dateCol, effective } from "./offline-period";
import { studentFee } from "./offline-state";

export interface RestInput {
  studentId: string;
  /** Qaysi oyning qolgani (yozuv oyi) */
  month: string;
  amountUzs: number;
  paidOn?: string;
  note: string | null;
  /** Tugma ikki marta bosilsa ham pul bir marta yozilsin */
  key: string;
  receiptKey?: string;
}

const paymentInclude = {
  parts: { orderBy: [{ paidOn: "asc" }, { createdAt: "asc" }] },
  student: {
    select: {
      feeUzs: true,
      user: { select: { firstName: true, lastName: true } },
      parents: { where: { status: "APPROVED" }, select: { parent: { select: { telegramId: true } } } },
      group: { select: { monthlyFeeUzs: true } },
    },
  },
} satisfies Prisma.OfflinePaymentInclude;
type Payment = Prisma.OfflinePaymentGetPayload<{ include: typeof paymentInclude }>;
type Tx = Prisma.TransactionClient;

/**
 * Qisman to'langan oy: qolgan pulni yozish, «Chegirma edi», «Qolganini kutaman» va oxirgi pulni qaytarish.
 * Oyning yozuvi bitta (`OfflinePayment`, summasi jami), har bir pul `OfflinePaymentPart`da: bitta pul bo'lsa u bo'sh.
 */
@Injectable()
export class OfflineRestService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notify: NotifyService,
  ) {}

  /** guard: to'lov bilan bitta tranzaksiyada (chekni band qilish) */
  async pay(actorId: string, d: RestInput, guard?: (tx: Tx) => Promise<void>) {
    const today = tashkentToday();
    const paidOn = d.paidOn ?? today;
    if (paidOn > today) throw new BadRequestException("Toʻlov sanasi kelajakda boʻlishi mumkin emas");
    const done = await this.prisma.$transaction(async (tx) => {
      const p = await this.locked(tx, { studentId_month: { studentId: d.studentId, month: d.month } });
      // Shu oynadan allaqachon yozilgan (ikki marta bosilgan yoki tarmoq qayta yuborgan)
      if (p.parts.some((x) => x.clientKey === d.key)) return null;
      await guard?.(tx);
      const rest = paymentRest(p, await this.fee(p));
      if (!rest) throw new ConflictException("Bu oy toʻliq toʻlangan. Sahifani yangilang");
      const part = { paymentId: p.id, amountUzs: d.amountUzs, paidOn: dateCol(paidOn), note: d.note, markedById: actorId };
      if (!p.parts.length) await tx.offlinePaymentPart.create({ data: this.firstPart(p) });
      const { id: partId } = await tx.offlinePaymentPart.create({ data: { ...part, clientKey: d.key, receiptKey: d.receiptKey ?? null } });
      const amountUzs = p.amountUzs + d.amountUzs;
      const left = Math.max(0, rest.priceUzs - amountUzs);
      const kind: RestKind | null = left ? "WAIT" : null;
      await tx.offlinePayment.update({ where: { id: p.id }, data: { amountUzs, priceUzs: rest.priceUzs, rest: kind } });
      return { p, left, partId };
    });
    if (!done) return { ok: true };
    await this.audit(actorId, "offline.rest", done.p, { amountUzs: d.amountUzs, paidOn, leftUzs: done.left });
    await this.tellParents(done.partId, done.p, d.amountUzs, done.left);
    return { ok: true };
  }

  /** «Chegirma edi» (qarz yopiladi) yoki «Qolganini kutaman» (qarzga qo'shiladi, eslatma borishi mumkin). ASK: ustoz bosganini qaytardi */
  async setKind(actorId: string, studentId: string, month: string, kind: RestKind | "ASK") {
    const p = await this.prisma.$transaction(async (tx) => {
      const row = await this.locked(tx, { studentId_month: { studentId, month } });
      const rest = paymentRest({ ...row, rest: row.rest === "DISCOUNT" ? "WAIT" : row.rest }, await this.fee(row));
      if (!rest) throw new ConflictException("Bu oy toʻliq toʻlangan. Sahifani yangilang");
      return tx.offlinePayment.update({
        where: { id: row.id },
        data: kind === "ASK" ? { priceUzs: null, rest: null } : { priceUzs: rest.priceUzs, rest: kind },
        include: paymentInclude,
      });
    });
    await this.audit(actorId, "offline.rest-kind", p, { kind });
    return { ok: true };
  }

  /** Bo'lib to'langan bo'lsa oxirgi yozilgan pulni oladi (by berilsa — faqat shu xodimnikini). false: olinadigan bo'lak yo'q */
  async removeLast(actorId: string, paymentId: string, by?: string): Promise<boolean> {
    const where = { paymentId, markedById: by };
    const last = await this.prisma.offlinePaymentPart.findFirst({ where, orderBy: [{ createdAt: "desc" }, { paidOn: "desc" }] });
    if (last) await this.removePart(actorId, paymentId, last.id);
    return !!last;
  }

  async removePart(actorId: string, paymentId: string, partId: string) {
    const r = await this.prisma.$transaction(async (tx) => {
      const p = await this.locked(tx, { id: paymentId });
      const gone = p.parts.find((x) => x.id === partId);
      if (!gone) return null;
      await trashPart(tx, actorId, p, gone);
      await tx.offlinePaymentPart.delete({ where: { id: partId } });
      const kept = p.parts.filter((x) => x !== gone);
      const [one] = kept;
      const amountUzs = p.amountUzs - gone.amountUzs;
      // Bitta pul qoldi: yozuvning o'ziga qaytadi, bo'laklar kerak emas
      const single = kept.length === 1 && one ? { paidOn: one.paidOn, note: one.note, markedById: one.markedById, receiptKey: one.receiptKey } : {};
      // Birinchi pul olindi, keyingilari qoldi: yozuvning o'zida eski chek belgisi qolmasin
      const receiptKey = gone.receiptKey && p.receiptKey === gone.receiptKey ? null : undefined;
      if (kept.length === 1) await tx.offlinePaymentPart.deleteMany({ where: { paymentId } });
      const rest = p.priceUzs && p.priceUzs > amountUzs ? ("WAIT" as const) : null;
      await tx.offlinePayment.update({ where: { id: paymentId }, data: { amountUzs, rest, receiptKey, ...single } });
      await reopenChatReceipt(tx, gone.receiptKey);
      return { p, gone };
    });
    if (r) await this.notify.release(`part:${partId}`);
    if (r) await this.audit(actorId, "offline.rest-undo", r.p, { amountUzs: r.gone.amountUzs, paidOn: r.gone.paidOn, note: r.gone.note });
  }

  /** Yozuv shu tranzaksiya tugaguncha qulflanadi: ikki kishi bir vaqtda pul yozsa, ikkinchisi yangi qoldiqni ko'radi */
  private async locked(tx: Tx, where: Prisma.OfflinePaymentWhereUniqueInput): Promise<Payment> {
    const found = await tx.offlinePayment.findUnique({ where, select: { id: true } });
    if (!found) throw new NotFoundException("Toʻlov topilmadi");
    await tx.$queryRaw`SELECT "id" FROM "OfflinePayment" WHERE "id" = ${found.id} FOR UPDATE`;
    const p = await tx.offlinePayment.findUnique({ where: { id: found.id }, include: paymentInclude });
    if (!p) throw new NotFoundException("Toʻlov topilmadi");
    return p;
  }

  private async fee({ student }: Payment) {
    return studentFee(student.feeUzs, student.group?.monthlyFeeUzs, await defaultMonthlyFee(this.prisma));
  }

  private firstPart(p: Payment): Prisma.OfflinePaymentPartUncheckedCreateInput {
    return {
      paymentId: p.id,
      amountUzs: p.amountUzs,
      paidOn: dateCol(effective(p).paidOn),
      note: p.note,
      markedById: p.markedById,
      receiptKey: p.receiptKey,
      createdAt: p.createdAt,
    };
  }

  private async tellParents(partId: string, p: Payment, amountUzs: number, left: number) {
    const { start, end } = effective(p);
    const tail = left ? `Yana ${formatSum(left)} soʻm qoldi.` : "Bu davr toʻliq toʻlandi. Rahmat!";
    const text = `✅ <b>${esc(fullName(p.student.user))}</b>ning ${periodLabel(start, end)} davri uchun yana ${formatSum(amountUzs)} soʻm qabul qilindi. ${tail}`;
    await Promise.all(p.student.parents.map((l) => this.notify.sendHeld(`part:${partId}`, l.parent.telegramId, text)));
  }

  private audit(actorId: string, action: string, p: Payment, meta: Prisma.InputJsonObject) {
    return this.prisma.auditLog.create({ data: { actorId, action, entity: "OfflinePayment", entityId: p.id, meta: { month: p.month, ...meta } } });
  }
}
