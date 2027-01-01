import type { Prisma, PrismaClient } from "@onatili/db";
import type { InboxView } from "@onatili/shared";

/** Navbatda "faol" turish muddati: shundan keyin so'rov «Eski so'rovlar»ga tushadi */
export const ACTIVE_DAYS = 30;
/** Shuncha kun faolsiz va hech narsa qilmagan o'quvchi o'zi arxivga o'tadi */
export const ARCHIVE_DAYS = 90;
const DAY = 86_400_000;

/** Ko'rib chiqilmagan, bloklanmagan, botga kirgan o'quvchi (arxivdagisi ham) */
export const unreviewedWhere: Prisma.StudentProfileWhereInput = {
  acceptedAt: null,
  user: { role: "STUDENT", telegramId: { not: null }, isBlocked: false },
};

/** «Ko'rib chiqish»da turgani: menyu belgisi, «Bugun» va ro'yxat bir xil son ko'rsatadi */
export const waitingReviewWhere: Prisma.StudentProfileWhereInput = { AND: [unreviewedWhere, { archivedAt: null }] };

/** Oxirgi `days` kunda kirgan yoki botni/ilovani ochgan */
function seenSince(days: number, now: Date): Prisma.StudentProfileWhereInput {
  const since = new Date(now.getTime() - days * DAY);
  return { OR: [{ createdAt: { gte: since } }, { user: { OR: [{ lastAppAt: { gte: since } }, { lastBotAt: { gte: since } }] } }] };
}

/** Tanlangan bo'lim uchun filtr: faol (30 kun) / eski (30 kundan oldin, arxivda emas) / arxiv */
export function viewWhere(view: InboxView, now = new Date()): Prisma.StudentProfileWhereInput {
  if (view === "archive") return { AND: [unreviewedWhere, { archivedAt: { not: null } }] };
  return { AND: [waitingReviewWhere, view === "active" ? seenSince(ACTIVE_DAYS, now) : { NOT: seenSince(ACTIVE_DAYS, now) }] };
}

/** Oxirgi faollik: kirgan, ilovani yoki botni oxirgi ochgan payt */
export function lastSeen(u: { createdAt: Date; lastAppAt: Date | null; lastBotAt: Date | null }): Date {
  return new Date(Math.max(u.createdAt.getTime(), u.lastAppAt?.getTime() ?? 0, u.lastBotAt?.getTime() ?? 0));
}

/** Takroriylik kaliti: bir xil telefon yoki bir xil ism (kichik harf, ortiqcha bo'shliqsiz) */
export function dupKeys(u: { firstName: string; lastName: string | null; phone: string | null }): string[] {
  const name = `${u.firstName} ${u.lastName ?? ""}`.toLowerCase().replace(/\s+/g, " ").trim();
  return [...(u.phone ? [`p:${u.phone.replace(/\D/g, "")}`] : []), ...(name.includes(" ") ? [`n:${name}`] : [])];
}

/**
 * 90 kundan ko'p faolsiz va hech narsa qilmagan (dars, test, esse, ota-ona so'rovi yo'q) o'quvchilarni arxivga oladi.
 * O'chirmaydi: `archivedAt` qo'yiladi, ustoz «Arxiv»dan qaytara oladi. Takror ishga tushirilsa zarar yo'q.
 */
export async function archiveStale(prisma: PrismaClient, now = new Date()): Promise<number> {
  const rows = await prisma.studentProfile.findMany({
    where: {
      AND: [
        unreviewedWhere,
        { archivedAt: null, groupId: null },
        { NOT: seenSince(ARCHIVE_DAYS, now) },
        { parents: { none: {} }, user: { essays: { none: {} }, attempts: { none: {} }, lessonProgress: { none: {} } } },
      ],
    },
    select: { id: true },
    take: 500,
  });
  if (!rows.length) return 0;
  const ids = rows.map((r) => r.id);
  const { count } = await prisma.studentProfile.updateMany({ where: { id: { in: ids }, archivedAt: null }, data: { archivedAt: now } });
  await prisma.auditLog.create({
    data: { actorId: null, action: "student.auto_archive", entity: "StudentProfile", entityId: ids[0] ?? "", meta: { count, days: ARCHIVE_DAYS, ids } },
  });
  return count;
}
