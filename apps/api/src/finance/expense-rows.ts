import { Prisma, type PrismaClient } from "@onatili/db";
import { type DateRange, expenseDays, type ExpenseRow, tashkentToday } from "@onatili/shared";
import { fullName } from "../common/full-name";
import { loadFinanceSettings, usdRate } from "./finance-settings";

const dateCol = (ymd: string) => new Date(`${ymd}T00:00:00Z`);
const ymd = (d: Date) => d.toISOString().slice(0, 10);
const include = { createdBy: { select: { firstName: true, lastName: true } } } satisfies Prisma.ExpenseInclude;
type Expense = Prisma.ExpenseGetPayload<{ include: typeof include }>;

/** Takrorlanuvchi yozuvning hisobga kerakli ko'rinishi */
export const planOf = (e: { date: Date; repeats: boolean; until: Date | null }) => ({ date: ymd(e.date), repeats: e.repeats, until: e.until && ymd(e.until) });

/**
 * Davr chiqimlari, yangisi birinchi. Har oylik chiqim shu davrdagi har bir kuni bilan alohida qator bo'lib chiqadi, bazada bitta.
 * Statistika ham, Hisob-kitob ham faqat shu yerdan o'qiydi. Dollar kursi faqat dollarda yozilgani bo'lsa so'raladi.
 */
export async function loadExpenses(prisma: PrismaClient, range: DateRange, today = tashkentToday()): Promise<ExpenseRow[]> {
  const from = dateCol(range.from);
  const to = dateCol(range.to);
  const list = await prisma.expense.findMany({
    where: {
      OR: [
        { repeats: false, date: { gte: from, lte: to } },
        { repeats: true, date: { lte: to }, OR: [{ until: null }, { until: { gte: from } }] },
      ],
    },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    include,
  });
  const rate = await rateFor(prisma, list);
  return list.flatMap((e) => expenseDays(planOf(e), range, today).map((day) => toRow(e, day, rate))).sort((a, b) => b.date.localeCompare(a.date));
}

/** Kuni hali kelmagan yozuvlar: ayirilmaydi, lekin ro'yxatda ko'rinadi (kiritgan ustoz «yo'qoldi» demasin) */
export async function upcomingExpenses(prisma: PrismaClient, today = tashkentToday()): Promise<ExpenseRow[]> {
  const list = await prisma.expense.findMany({ where: { date: { gt: dateCol(today) }, until: null }, orderBy: { date: "asc" }, take: 50, include });
  const rate = await rateFor(prisma, list);
  return list.map((e) => toRow(e, ymd(e.date), rate));
}

async function rateFor(prisma: PrismaClient, list: Expense[]): Promise<number | null> {
  return list.some((e) => e.currency === "USD") ? (await usdRate(await loadFinanceSettings(prisma))).rate : null;
}

function toRow(e: Expense, day: string, rate: number | null): ExpenseRow {
  const usd = e.currency === "USD";
  return {
    id: e.id,
    date: day,
    category: e.category,
    amount: e.amount,
    currency: usd ? "USD" : "UZS",
    provider: (e.provider as ExpenseRow["provider"]) ?? null,
    note: e.note,
    amountUzs: Math.round(usd ? e.amount * (rate ?? 0) : e.amount),
    author: e.createdBy && fullName(e.createdBy),
    repeats: e.repeats,
    since: ymd(e.date),
    until: e.until && ymd(e.until),
  };
}
