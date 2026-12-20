import { parseSchedule, type AdminTodayLesson } from "@onatili/shared";
import type { PrismaService } from "../../prisma/prisma.service";

/**
 * Bugungi darslar: jadvalida bugungi hafta kuni bor faol guruhlar. Jadvaldan kun tushunilmagan guruh
 * faqat bugun davomati belgilangan bo'lsa chiqadi (taxmin qilinmaydi). Faqat guruhning hozirgi o'quvchilari sanaladi
 */
export async function todayLessons(prisma: PrismaService, now = new Date()): Promise<AdminTodayLesson[]> {
  const local = new Date(now.getTime() + 5 * 3600_000);
  const nowMin = local.getUTCHours() * 60 + local.getUTCMinutes();
  const today = new Date(`${local.toISOString().slice(0, 10)}T00:00:00.000Z`);
  const groups = await prisma.group.findMany({
    where: { isActive: true, students: { some: {} } },
    select: { id: true, name: true, schedule: true, students: { select: { attendance: { where: { date: today }, select: { status: true } } } } },
  });
  const out: AdminTodayLesson[] = [];
  for (const g of groups) {
    const s = parseSchedule(g.schedule);
    const marks = g.students.flatMap((x) => x.attendance);
    if (!(s.days ? s.days.includes(today.getUTCDay()) : marks.length > 0)) continue;
    // Yarmidan ko'pi belgilangan bo'lsa davomat olingan (o'tib ketgan darslar eslatmasidagi qoida)
    const done = marks.length > 0 && marks.length * 2 >= g.students.length;
    out.push({
      groupId: g.id,
      name: g.name,
      schedule: g.schedule,
      startMin: s.minutes,
      students: g.students.length,
      marked: marks.length,
      present: marks.filter((m) => m.status === "PRESENT" || m.status === "LATE").length,
      state: done ? "DONE" : s.minutes !== null && nowMin < s.minutes ? "LATER" : "NOW",
    });
  }
  // Vaqt tartibida; vaqti yo'qlar oxirida
  return out.sort((a, b) => (a.startMin ?? 1e9) - (b.startMin ?? 1e9) || a.name.localeCompare(b.name));
}
