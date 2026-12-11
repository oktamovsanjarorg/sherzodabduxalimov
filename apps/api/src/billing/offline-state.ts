import type { Prisma, PrismaClient } from "@onatili/db";
import { addDays, monthBounds, offlinePayState, tashkentToday } from "@onatili/shared";
import { effectiveFee } from "./fee";
import { coverage, dateCol, type PayRecord, ymdOf } from "./offline-period";

/** To'lov holatini hisoblash uchun o'quvchidan o'qiladigan ustunlar */
export const payStateSelect = {
  startedOn: true,
  feeUzs: true,
  offlinePayments: { orderBy: { month: "desc" }, take: 24, select: { month: true, periodStart: true, periodEnd: true, paidOn: true, createdAt: true } },
} satisfies Prisma.StudentProfileSelect;

export interface PayStudent {
  startedOn: Date | null;
  feeUzs: number | null;
  offlinePayments: PayRecord[];
}

/** O'quvchining amaldagi narxi: o'ziniki (0 — bepul), bo'lmasa guruhniki yoki umumiy */
export const studentFee = (own: number | null, groupFee: number | null | undefined, defaultFee: number | null) => own ?? effectiveFee(groupFee, defaultFee);

/** Bitta o'quvchining to'lov holati: hamma sahifa shu funksiyadan oladi, shuning uchun raqamlar bir xil chiqadi */
export function payStateOf(s: PayStudent, feeUzs: number | null, ref = tashkentToday()) {
  const startedOn = s.startedOn ? ymdOf(s.startedOn) : null;
  const cov = coverage(s.offlinePayments, ref, startedOn);
  return { ...cov, ...offlinePayState({ coveredUntil: cov.coveredUntil, startedOn, feeUzs }, ref), startedOn };
}

/** Pul shu oyda qo'lga tushgan: to'lov sanasi bo'yicha (eski yozuvda sana yo'q, kiritilgan kun) */
export function receivedInMonth(month: string): Prisma.OfflinePaymentWhereInput {
  const b = monthBounds(month);
  const tz = (ymd: string) => new Date(`${ymd}T00:00:00+05:00`);
  return {
    OR: [{ paidOn: { gte: dateCol(b.start), lte: dateCol(b.end) } }, { paidOn: null, createdAt: { gte: tz(b.start), lt: tz(addDays(b.end, 1)) } }],
  };
}

/** Shu oyda qo'lga tushgan offline to'lovlar summasi */
export async function receivedSum(prisma: Pick<PrismaClient, "offlinePayment">, month: string, groupId?: string): Promise<number> {
  const r = await prisma.offlinePayment.aggregate({ where: { ...receivedInMonth(month), ...(groupId ? { groupId } : {}) }, _sum: { amountUzs: true } });
  return r._sum.amountUzs ?? 0;
}

/**
 * Guruhga birinchi marta qo'shilgan o'quvchining boshlagan sanasi bugun (keyin ustoz o'zgartira oladi): sanasiz qarz hisoblanmaydi.
 * Avval darsga kelgan bo'lsa tegilmaydi: haqiqiy sana oldinroq, uni To'lovlar sahifasi davomatdan taklif qiladi.
 */
export const fillStartedOn = (prisma: Pick<PrismaClient, "studentProfile">, studentIds: string[]) =>
  prisma.studentProfile.updateMany({
    where: { id: { in: studentIds }, startedOn: null, attendance: { none: {} } },
    data: { startedOn: dateCol(tashkentToday()) },
  });
