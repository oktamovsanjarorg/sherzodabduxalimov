import type { Prisma, PrismaClient } from "@onatili/db";
import { addDays, currentMonth, type DateRange, monthBounds, monthOfYmd, offlinePayState, rangeMonths, restTotal, tashkentToday } from "@onatili/shared";
import { effectiveFee } from "./fee";
import { type MoneyRecord, moneySelect, partialMonths } from "./offline-money";
import { coverage, dateCol, ymdOf } from "./offline-period";

/** To'lov holatini hisoblash uchun o'quvchidan o'qiladigan ustunlar */
export const payStateSelect = {
  startedOn: true,
  feeUzs: true,
  offlinePayments: { orderBy: { month: "desc" }, take: 24, select: moneySelect },
} satisfies Prisma.StudentProfileSelect;

export interface PayStudent {
  startedOn: Date | null;
  feeUzs: number | null;
  offlinePayments: MoneyRecord[];
}

/**
 * Shu oyda to'lashi kutilgan o'quvchilar: hozir faol guruhda, bloklanmagan va o'sha oyda o'qigan. Guruhdan chiqarilgan, bloklangan va
 * o'qishni tugatgan bu yerga kirmaydi (to'lagan puli `loadIncome`da qoladi). Hisob keyin ochilgan bo'lsa ham boshlagan sanasi yoki
 * shu oy to'lovi bo'lsa kiradi: ustoz o'quvchilarni ro'yxatga keyinroq kiritgan, aks holda o'tgan oylar bo'sh chiqadi.
 */
export function studyingIn(range: DateRange, today = tashkentToday()): Prisma.StudentProfileWhereInput {
  // Bugun bilan tugasa oy oxirigacha: ertaga boshlaydigan o'quvchi To'lovlarda ham bor
  const end = range.to >= today ? monthBounds(monthOfYmd(range.to)).end : range.to;
  return {
    group: { isActive: true },
    user: { role: "STUDENT", isBlocked: false },
    OR: [
      { startedOn: { lte: dateCol(end) } },
      { startedOn: null, user: { createdAt: { lt: new Date(`${addDays(end, 1)}T00:00:00+05:00`) } } },
      { offlinePayments: { some: { month: { in: rangeMonths(range) } } } },
    ],
  };
}

/** O'quvchining amaldagi narxi: o'ziniki (0 — bepul), bo'lmasa guruhniki yoki umumiy */
export const studentFee = (own: number | null, groupFee: number | null | undefined, defaultFee: number | null) => own ?? effectiveFee(groupFee, defaultFee);

/** Bitta o'quvchining to'lov holati: hamma sahifa shu funksiyadan oladi, shuning uchun raqamlar bir xil chiqadi */
export function payStateOf(s: PayStudent, feeUzs: number | null, ref = tashkentToday()) {
  const startedOn = s.startedOn ? ymdOf(s.startedOn) : null;
  const cov = coverage(s.offlinePayments, ref, startedOn);
  const pay = offlinePayState({ coveredUntil: cov.coveredUntil, startedOn, feeUzs }, ref);
  // Bugungi holatda oldindan to'langan oylar ham kiradi: ikki oyga to'laganga «3 kun qoldi, toʻlang» deyilmaydi
  const ahead = pay.state === "PAID" && ref === tashkentToday();
  // Qisman to'langan oylar: o'tgan oy hisobotida faqat shu oygacha bo'lganlari
  const upTo = monthOfYmd(ref);
  const partials = partialMonths(
    s.offlinePayments.filter((p) => upTo === currentMonth() || p.month <= upTo),
    feeUzs,
  );
  return { ...cov, coveredUntil: ahead ? cov.paidThrough : cov.coveredUntil, ...pay, startedOn, partials, restUzs: restTotal(partials) };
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
