import { formatMoney } from "./format";
import type { DateRange } from "./date-range";
import type { ExpenseCategory } from "./finance-types";
import { addMonths } from "./period";

/** «Har oy takrorlanadi»: bitta yozuv, keyingi oylar hisoblab chiqiladi (nusxa yozilmaydi, ikki marta sanalmaydi) */
export interface RepeatingExpense {
  date: string;
  repeats: boolean;
  /** Oxirgi kun (ichida); null: to'xtatilmagan */
  until: string | null;
}

/**
 * Chiqim shu davrda qaysi kunlari bor. Takrorlanuvchi har oy o'sha kuni (31-kun qisqa oyda oxirgi kun), faqat kuni kelgani:
 * ertangi ijara bugun ayirilmaydi.
 */
export function expenseDays(e: RepeatingExpense, range: DateRange, today: string): string[] {
  if (!e.repeats) return e.date >= range.from && e.date <= range.to && e.date <= today ? [e.date] : [];
  const last = [range.to, today, e.until ?? range.to].reduce((a, b) => (a < b ? a : b));
  const out: string[] = [];
  for (let n = 0, d = e.date; d <= last; n++, d = addMonths(e.date, n)) if (d >= range.from) out.push(d);
  return out;
}

/** Shu oydagi (yoki undan keyingi birinchi) kuni: o'zgartirish shu kundan kuchga kiradi */
export function expenseDayIn(e: Pick<RepeatingExpense, "date">, month: string): string {
  let d = e.date;
  for (let n = 1; d.slice(0, 7) < month; n++) d = addMonths(e.date, n);
  return d;
}

export type ExpenseGroup = "HELPERS" | "PARTNER" | "RENT" | "OTHER";
export const EXPENSE_GROUPS: readonly ExpenseGroup[] = ["HELPERS", "PARTNER", "RENT", "OTHER"];
export const EXPENSE_GROUP_LABELS: Record<ExpenseGroup, string> = {
  HELPERS: "Yordamchilar",
  PARTNER: "Sherik ustoz ulushi",
  RENT: "Ijara",
  OTHER: "Boshqa",
};
export const GROUP_CATEGORY: Record<ExpenseGroup, ExpenseCategory> = { HELPERS: "SALARY", PARTNER: "PARTNER", RENT: "RENT", OTHER: "OTHER" };
export const expenseGroup = (c: ExpenseCategory): ExpenseGroup => EXPENSE_GROUPS.find((g) => GROUP_CATEGORY[g] === c) ?? "OTHER";

export interface ExpenseSum {
  group: ExpenseGroup;
  amountUzs: number;
}
/** Turlari bo'yicha yig'indi, 0 bo'lgani chiqmaydi */
export function expenseSums(rows: readonly { category: ExpenseCategory; amountUzs: number }[]): ExpenseSum[] {
  return EXPENSE_GROUPS.map((group) => ({
    group,
    amountUzs: rows.reduce((t, r) => t + (expenseGroup(r.category) === group ? r.amountUzs : 0), 0),
  })).filter((x) => x.amountUzs > 0);
}

export interface NetLine {
  label: string;
  value: string;
  kind: "total" | "minus" | "net";
}
/** «Jami toʻlandi», ayirmalar va «Qoʻlingizda qoldi». Xarajat yozilmagan bo'lsa null: faqat «Jami» turadi */
export function netLines(totalUzs: number, expenses: readonly ExpenseSum[] | null): NetLine[] | null {
  if (!expenses?.length) return null;
  const left = totalUzs - expenses.reduce((t, x) => t + x.amountUzs, 0);
  return [
    { label: "Jami toʻlandi", value: formatMoney(totalUzs), kind: "total" },
    ...expenses.map((x): NetLine => ({ label: EXPENSE_GROUP_LABELS[x.group], value: `−\u00a0${formatMoney(x.amountUzs)}`, kind: "minus" })),
    { label: "Qoʻlingizda qoldi", value: formatMoney(left), kind: "net" },
  ];
}
