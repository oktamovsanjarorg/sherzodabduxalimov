import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";
import { defaultPeriodEnd, monthOfYmd, restTotal, tashkentToday } from "@onatili/shared";
import { PrismaService } from "../prisma/prisma.service";
import { OfflineMarkService } from "./offline-mark.service";
import { OfflineRestService } from "./offline-rest.service";
import { OfflineBillingService } from "./offline.service";
import { paidByReceipt } from "./chat-receipt-link";
import { coverage, effective } from "./offline-period";

/** To'lov yozuvi qaysi chekdan ekani: bekor qilinganda aynan shu pul olinadi */
const receiptKeyOf = (paymentId: string) => `payment:${paymentId}`;
const NOTE = "Chek (ilovadan)";

/**
 * F-02: guruh o'quvchisi oylik to'lov chekini ilovadan yuboradi. Tasdiqlash xodimda: tasdiqlansa
 * oddiy "To'ladi" belgisi qo'yiladi (davr o'quvchining oxirgi to'lovidan keyin boshlanadi), ota-onaga xabar boradi.
 */
@Injectable()
export class GroupReceiptService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly offline: OfflineBillingService,
    private readonly marks: OfflineMarkService,
    private readonly rest: OfflineRestService,
  ) {}

  /** Chek summasi: o'quvchining oylik narxi yoki (oyi tugamagan, bir qismi qolgan bo'lsa) qolgani. Guruhda emas, bepul yoki narx noma'lum bo'lsa — xato */
  async amountFor(userId: string): Promise<number> {
    const mine = await this.offline.mine(userId);
    if (!mine) throw new ConflictException("Siz offline guruhda emassiz");
    if (!mine.monthlyFeeUzs)
      throw new ConflictException(mine.monthlyFeeUzs === 0 ? "Siz bepul oʻqiysiz: toʻlov kerak emas" : "Oylik narx belgilanmagan: ustozga murojaat qiling");
    return mine.payment?.state === "PAID" && mine.payment.restUzs ? mine.payment.restUzs : mine.monthlyFeeUzs;
  }

  /** Tasdiqlash: chek summasi bilan keyingi davr uchun to'lov belgilanadi. Xato bo'lsa chek PENDING holatiga qaytadi */
  async approve(actorId: string, payment: { id: string; userId: string; amountUzs: number; createdAt: Date }) {
    const profile = await this.prisma.studentProfile.findUnique({ where: { userId: payment.userId }, select: { id: true } });
    if (!profile) throw new BadRequestException("Oʻquvchi topilmadi");
    const receiptKey = receiptKeyOf(payment.id);
    // To'lovi Korzinkadan tiklangan: shu chekning puli joyida, ikkinchi marta yozilmaydi
    const done = await this.prisma.offlinePayment.findFirst({ where: { studentId: profile.id, ...paidByReceipt(receiptKey) }, orderBy: { month: "asc" } });
    if (done) {
      await this.prisma.payment.update({ where: { id: payment.id }, data: { offlineMonth: done.month } });
      return { month: done.month, periodStart: effective(done).start };
    }
    const next = await this.offline.nextPeriod(profile.id);
    // Pul chek yuborilgan kuni o'tkazilgan: ustoz ertasiga (yoki keyingi oyda) tasdiqlasa ham «kechikdi» bo'lib qolmasin
    const paidOn = tashkentToday(payment.createdAt.getTime());
    const open = next.partials.filter((x) => x.confirmed);
    const [first] = open;
    if (first && restTotal(open) === payment.amountUzs) {
      const pay = { studentId: profile.id, paidOn, note: NOTE, receiptKey };
      try {
        for (const x of open) await this.rest.pay(actorId, { ...pay, month: x.month, amountUzs: x.restUzs, key: `${receiptKey}:${x.month}` });
      } catch (e) {
        // Yarmi yozilib qolmasin: chek PENDING'ga qaytadi va qayta tasdiqlanadi
        await this.marks.removeReceipt(actorId, receiptKey);
        throw e;
      }
      await this.prisma.payment.update({ where: { id: payment.id }, data: { offlineMonth: first.month } });
      return { month: first.month, periodStart: first.start };
    }
    await this.checkNotPaidSince(profile.id, payment, next.feeUzs);
    const periodStart = next.nextPeriodStart;
    await this.marks.mark(
      actorId,
      {
        studentId: profile.id,
        periodStart,
        periodEnd: defaultPeriodEnd(periodStart),
        paidOn,
        amountUzs: payment.amountUzs,
        feeUzs: payment.amountUzs,
        receiptKey,
        note: NOTE,
      },
      { onlyNew: true },
    );
    const month = monthOfYmd(periodStart);
    await this.prisma.payment.update({ where: { id: payment.id }, data: { offlineMonth: month } });
    return { month, periodStart };
  }

  /**
   * Chek kutib turganda ustoz shu pulni qo'lda yozib qo'ygan bo'lishi mumkin. Unda chek keyingi oyga yozilib, bitta pul ikki oylik
   * bo'lib qolmasin: chek yuborilgan paytdagi davr (yoki qolgan qismi) shu orada yopilgan bo'lsa, tasdiqlash to'xtaydi.
   */
  private async checkNotPaidSince(studentId: string, chek: { amountUzs: number; createdAt: Date }, feeUzs: number | null) {
    const s = await this.prisma.studentProfile.findUniqueOrThrow({
      where: { id: studentId },
      select: { startedOn: true, offlinePayments: { include: { parts: true } } },
    });
    const sent = chek.createdAt.getTime();
    const before = s.offlinePayments.filter((p) => p.createdAt.getTime() < sent);
    const startedOn = s.startedOn?.toISOString().slice(0, 10) ?? null;
    const target = coverage(before, tashkentToday(sent), startedOn).nextPeriodStart;
    const covers = (p: (typeof before)[number]) => effective(p).start <= target && effective(p).end >= target;
    const byHand = s.offlinePayments.some((p) => p.createdAt.getTime() >= sent && !p.receiptKey?.startsWith("payment:") && covers(p));
    // Chek qolgan pul uchun edi: o'sha paytda qancha qolgani hozirgi yozuvdan tiklanadi
    const restThen = before.flatMap((p) => {
      const had = p.parts.length ? p.parts.reduce((t, x) => t + (x.createdAt.getTime() < sent ? x.amountUzs : 0), 0) : p.amountUzs;
      return p.priceUzs && p.priceUzs > had ? [p.priceUzs - had] : [];
    });
    const forRest = chek.amountUzs !== feeUzs && [...restThen, restThen.reduce((t, x) => t + x, 0)].includes(chek.amountUzs);
    if (byHand || forRest)
      throw new ConflictException(
        "Chek yuborilgandan keyin bu davr toʻlovi qoʻlda yozilgan. Oʻsha pul boʻlsa, chekni rad eting; boshqa pul boʻlsa, keyingi oyga qoʻlda yozing",
      );
  }

  /** Tasdiqlangan chek bekor qilinsa: u yaratgan "To'ladi" belgisi ham olib tashlanadi */
  async revoke(actorId: string, payment: { id: string; userId: string; offlineMonth: string | null }) {
    if (await this.marks.removeReceipt(actorId, receiptKeyOf(payment.id))) return;
    if (!payment.offlineMonth) return;
    // Chek belgisi (receiptKey) paydo bo'lishidan oldin yozilgani. Shu oyga keyin qo'lda yozilgan boshqa pulga tegilmaydi
    const old = { month: payment.offlineMonth, receiptKey: null, note: NOTE, student: { userId: payment.userId } };
    if (!(await this.prisma.offlinePayment.count({ where: old }))) return;
    const profile = await this.prisma.studentProfile.findUnique({ where: { userId: payment.userId }, select: { id: true } });
    if (profile) await this.marks.unmark(actorId, profile.id, payment.offlineMonth).catch(() => undefined);
  }
}
