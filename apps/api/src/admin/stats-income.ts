import type { PrismaClient } from "@onatili/db";
import {
  addMonths,
  type DateRange,
  expenseSums,
  type ExpenseSum,
  isThisMonth,
  type MonthIncome,
  monthOfYmd,
  monthPart,
  rangeIncome,
  rangeMonths,
  tashkentToday,
  type TeacherStats,
} from "@onatili/shared";
import { defaultMonthlyFee } from "../billing/fee";
import { loadMoney } from "../billing/month-income";
import { payStateOf, payStateSelect, studentFee, studyingIn } from "../billing/offline-state";
import { loadExpenses } from "../finance/expense-rows";

/** Bir oylik ko'rinishda (shu oy yoki eski panel so'ragan oy) taqqoslash uchun oxirgi 6 oy, boshqa davrda faqat davr oylari */
const LAST = 6;

/** Statistikadagi «Daromad»: tushum, xarajatlar (faqat ega), qarzdorlar. Hammasi bitta davrdan */
export async function statsIncome(
  prisma: PrismaClient,
  range: DateRange,
  opts: { owner: boolean; oneMonth: boolean },
): Promise<NonNullable<TeacherStats["income"]>> {
  const today = tashkentToday();
  const last6 = opts.oneMonth || isThisMonth(range, today);
  const wide = last6 ? { from: addMonths(`${monthOfYmd(range.to)}-01`, 1 - LAST), to: range.to } : range;
  const [money, expenses, debt] = await Promise.all([
    loadMoney(prisma, wide),
    opts.owner ? loadExpenses(prisma, wide, today) : null,
    debtors(prisma, range, today),
  ]);
  const income = (r: DateRange): MonthIncome => rangeIncome(r, money.groups, money.app);
  const spent = (r: DateRange): ExpenseSum[] => expenseSums((expenses ?? []).filter((e) => e.date >= r.from && e.date <= r.to));
  const parts = rangeMonths(wide).map((m) => monthPart(wide, m));
  return {
    last6,
    total: income(range),
    months: parts.map(income),
    expenses: expenses && { total: spent(range), months: parts.map(spent) },
    ...debt,
  };
}

/** Davr oxiridagi holat. To'lovlar sahifasi bilan bir xil qoida: muhlatdagi, yangi va bepul o'quvchi qarzdor emas */
async function debtors(prisma: PrismaClient, range: DateRange, today: string) {
  const students = await prisma.studentProfile.findMany({
    where: studyingIn(range, today),
    select: { ...payStateSelect, group: { select: { monthlyFeeUzs: true } } },
  });
  const defaultFee = await defaultMonthlyFee(prisma);
  const states = students.map((s) => payStateOf(s, studentFee(s.feeUzs, s.group?.monthlyFeeUzs, defaultFee), range.to));
  const partials = states.filter((p) => p.state === "PAID" && p.partials.length > 0);
  return {
    offlineDebtors: states.filter((p) => p.state === "DEBTOR").length,
    partials: { students: partials.length, restUzs: partials.reduce((t, p) => t + p.restUzs, 0) },
    feeMissing: defaultFee ? 0 : students.filter((s) => !s.group?.monthlyFeeUzs).length,
  };
}
