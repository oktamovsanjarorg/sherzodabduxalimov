import type { PrismaClient } from "@onatili/db";
import { lessonDaysAhead, tashkentToday, type AbsenceAhead, type AbsenceSourceName } from "@onatili/shared";
import { dateCol, ymdOf } from "../billing/offline-period";

/** O'quvchi ota-onasi aytganini bekor qilolmaydi va almashtirolmaydi */
export const mayChange = (by: AbsenceSourceName, speaker: AbsenceSourceName | null) => speaker !== null && (speaker !== "STUDENT" || by === "STUDENT");

/**
 * Oldindan aytish bloki (o'quvchi «Bugun»i va ota-ona «Farzandim»i): qaysi kunlarga aytsa bo'ladi va nima aytilgan.
 * Davomati belgilangan kun ikkalasida ham yo'q. speaker null: xodim ko'ryapti. Guruhsizda null
 */
export async function absenceAhead(
  prisma: PrismaClient,
  sp: { id: string; group: { schedule: string | null } | null },
  speaker: AbsenceSourceName | null,
  now: number = Date.now(),
): Promise<AbsenceAhead | null> {
  if (!sp.group) return null;
  const today = tashkentToday(now);
  const local = new Date(now + 5 * 3600_000);
  const from = { studentId: sp.id, date: { gte: dateCol(today) } };
  const [notices, marked] = await Promise.all([
    prisma.absenceNotice.findMany({ where: from, orderBy: { date: "asc" } }),
    prisma.attendance.findMany({ where: from, select: { date: true } }),
  ]);
  const done = new Set(marked.map((a) => ymdOf(a.date)));
  const told = new Set(notices.map((n) => ymdOf(n.date)));
  return {
    days: lessonDaysAhead(sp.group.schedule, today, local.getUTCHours() * 60 + local.getUTCMinutes()).filter((d) => !done.has(d) && !told.has(d)),
    notices: notices
      .filter((n) => !done.has(ymdOf(n.date)))
      .map((n) => ({ id: n.id, date: ymdOf(n.date), kind: n.kind, text: n.text, by: n.by, canCancel: mayChange(n.by, speaker) })),
  };
}
