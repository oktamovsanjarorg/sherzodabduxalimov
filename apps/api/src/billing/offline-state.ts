import type { Prisma, PrismaClient } from "@onatili/db";
import { offlinePayState, tashkentToday } from "@onatili/shared";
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

/**
 * Guruhga birinchi marta qo'shilgan o'quvchining boshlagan sanasi bugun (keyin ustoz o'zgartira oladi): sanasiz qarz hisoblanmaydi.
 * Avval darsga kelgan bo'lsa tegilmaydi: haqiqiy sana oldinroq, uni To'lovlar sahifasi davomatdan taklif qiladi.
 */
export const fillStartedOn = (prisma: Pick<PrismaClient, "studentProfile">, studentIds: string[]) =>
  prisma.studentProfile.updateMany({
    where: { id: { in: studentIds }, startedOn: null, attendance: { none: {} } },
    data: { startedOn: dateCol(tashkentToday()) },
  });
