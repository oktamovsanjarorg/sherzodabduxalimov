import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";
import { defaultPeriodEnd, monthOfYmd, tashkentToday } from "@onatili/shared";
import { PrismaService } from "../prisma/prisma.service";
import { OfflineMarkService } from "./offline-mark.service";
import { OfflineBillingService } from "./offline.service";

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
  ) {}

  /** Chek summasi: o'quvchining oylik narxi. Guruhda emas, bepul yoki narx noma'lum bo'lsa — xato */
  async amountFor(userId: string): Promise<number> {
    const mine = await this.offline.mine(userId);
    if (!mine) throw new ConflictException("Siz offline guruhda emassiz");
    if (!mine.monthlyFeeUzs)
      throw new ConflictException(mine.monthlyFeeUzs === 0 ? "Siz bepul oʻqiysiz: toʻlov kerak emas" : "Oylik narx belgilanmagan: ustozga murojaat qiling");
    return mine.monthlyFeeUzs;
  }

  /** Tasdiqlash: chek summasi bilan keyingi davr uchun to'lov belgilanadi. Xato bo'lsa chek PENDING holatiga qaytadi */
  async approve(actorId: string, payment: { id: string; userId: string; amountUzs: number; createdAt: Date }) {
    const profile = await this.prisma.studentProfile.findUnique({ where: { userId: payment.userId }, select: { id: true } });
    if (!profile) throw new BadRequestException("Oʻquvchi topilmadi");
    const next = await this.offline.nextPeriod(profile.id);
    const periodStart = next.nextPeriodStart;
    await this.marks.mark(
      actorId,
      {
        studentId: profile.id,
        periodStart,
        periodEnd: defaultPeriodEnd(periodStart),
        // Pul chek yuborilgan kuni o'tkazilgan: ustoz ertasiga (yoki keyingi oyda) tasdiqlasa ham «kechikdi» bo'lib qolmasin
        paidOn: tashkentToday(payment.createdAt.getTime()),
        amountUzs: payment.amountUzs,
        note: "Chek (ilovadan)",
      },
      { onlyNew: true },
    );
    const month = monthOfYmd(periodStart);
    await this.prisma.payment.update({ where: { id: payment.id }, data: { offlineMonth: month } });
    return { month, periodStart };
  }

  /** Tasdiqlangan chek bekor qilinsa: u yaratgan "To'ladi" belgisi ham olib tashlanadi */
  async revoke(actorId: string, payment: { userId: string; offlineMonth: string | null }) {
    if (!payment.offlineMonth) return;
    const profile = await this.prisma.studentProfile.findUnique({ where: { userId: payment.userId }, select: { id: true } });
    if (profile) await this.marks.unmark(actorId, profile.id, payment.offlineMonth).catch(() => undefined);
  }
}
