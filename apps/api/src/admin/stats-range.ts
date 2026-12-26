import { BadRequestException } from "@nestjs/common";
import type { PrismaClient } from "@onatili/db";
import { addDays, addMonths, type DateRange, MONTH_RE, monthBounds, monthOfYmd, tashkentToday, YMD_RE } from "@onatili/shared";

export interface RangeQuery {
  from?: string;
  to?: string;
  /** all: birinchi yozuvdan bugungacha */
  range?: string;
  /** Eski panel: butun oy */
  month?: string;
}

/** 30-fevral ham rad etiladi */
function isDay(d: string) {
  const t = Date.parse(`${d}T00:00:00Z`);
  return YMD_RE.test(d) && !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === d;
}

/** So'rovdagi davr. Hech narsa berilmasa shu oy; kelajak kunlari kesiladi (hali ma'lumoti yo'q) */
export async function parseRange(prisma: PrismaClient, q: RangeQuery): Promise<DateRange> {
  const today = tashkentToday();
  if (q.range === "all") return { from: await firstDay(prisma, today), to: today };
  if (q.from || q.to) {
    const from = q.from ?? "";
    const to = q.to ?? today;
    if (!isDay(from) || !isDay(to)) throw new BadRequestException("Sana YYYY-MM-DD koʻrinishida boʻlishi kerak");
    if (from > to || from > today) throw new BadRequestException("Davr oxiri boshidan oldin boʻlishi mumkin emas");
    if (from < addMonths(today, -120)) throw new BadRequestException("Davr 10 yildan uzun boʻlishi mumkin emas");
    return { from, to: to > today ? today : to };
  }
  const month = q.month || monthOfYmd(today);
  if (!MONTH_RE.test(month)) throw new BadRequestException("Oy notoʻgʻri (YYYY-MM)");
  const { start, end } = monthBounds(month);
  return { from: start, to: month === monthOfYmd(today) ? today : end };
}

/** «Hammasi» qaysi oydan: birinchi o'quvchi, birinchi to'lov davri, birinchi davomat yoki chiqim (qaysi biri oldin) */
async function firstDay(prisma: PrismaClient, today: string): Promise<string> {
  const [user, pay, lesson, expense] = await Promise.all([
    prisma.user.findFirst({ where: { role: "STUDENT" }, orderBy: { createdAt: "asc" }, select: { createdAt: true } }),
    prisma.offlinePayment.findFirst({ orderBy: { month: "asc" }, select: { month: true } }),
    prisma.attendance.findFirst({ orderBy: { date: "asc" }, select: { date: true } }),
    prisma.expense.findFirst({ orderBy: { date: "asc" }, select: { date: true } }),
  ]);
  const days = [
    user && tashkentToday(user.createdAt.getTime()),
    pay && `${pay.month}-01`,
    lesson?.date.toISOString().slice(0, 10),
    expense?.date.toISOString().slice(0, 10),
  ].filter((d): d is string => !!d && d <= today);
  return `${monthOfYmd(days.sort()[0] ?? today)}-01`;
}

/** Davrning Toshkent vaqtidagi chegaralari: gte / lt */
export const rangeInstants = (r: DateRange) => ({ from: new Date(`${r.from}T00:00:00+05:00`), to: new Date(`${addDays(r.to, 1)}T00:00:00+05:00`) });
/** @db.Date ustunlari uchun: gte / lte */
export const rangeDates = (r: DateRange) => ({ gte: new Date(`${r.from}T00:00:00Z`), lte: new Date(`${r.to}T00:00:00Z`) });
