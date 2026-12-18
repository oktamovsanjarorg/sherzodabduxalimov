import { ymdOf } from "../billing/offline-period";
import type { PrismaService } from "../prisma/prisma.service";

/** Shuncha va undan ko'p o'quvchiga bir kunda faqat «1» qo'yilgan bo'lsa — bu baho emas, belgi */
const MARK_ONLY_MIN = 5;

export const markKey = (r: { groupId: string; date: Date }) => `${r.groupId}|${ymdOf(r.date)}`;

/**
 * Butun guruhga bir xil «1» qo'yilgan kunlar: bu dars bahosi emas, belgi (prod'da ko'p uchraydi: 49 kishiga 1).
 * «1/5» bo'lib ko'rinib, o'rtacha bahoni noto'g'ri tushirmasligi uchun bunday kunlarning bahosi ko'rsatilmaydi
 */
export async function markOnlyDays(prisma: PrismaService, rows: { groupId: string; date: Date }[]): Promise<Set<string>> {
  if (!rows.length) return new Set<string>();
  const days = await prisma.attendance.groupBy({
    by: ["groupId", "date"],
    where: { OR: rows.map((r) => ({ groupId: r.groupId, date: r.date })), grade: { not: null } },
    _min: { grade: true },
    _max: { grade: true },
    _count: { grade: true },
  });
  return new Set(days.filter((d) => d._count.grade >= MARK_ONLY_MIN && d._min.grade === 1 && d._max.grade === 1).map(markKey));
}
