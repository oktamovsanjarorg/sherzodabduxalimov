import { STAFF_ROLES, type ChatPerson } from "@onatili/shared";
import { fullName } from "../advisor/facts";
import type { PrismaService } from "../prisma/prisma.service";
import { userSearchWhere } from "../users/user-search";

const personSelect = {
  id: true,
  firstName: true,
  lastName: true,
  username: true,
  phone: true,
  telegramId: true,
  parentLinks: {
    where: { status: { not: "REJECTED" as const } },
    select: { student: { select: { id: true, group: { select: { name: true } }, user: { select: { firstName: true, lastName: true } } } } },
  },
  student: { select: { id: true, group: { select: { name: true } } } },
};

/** Suhbat egalari kim: ota-ona (farzandlari bilan) yoki o'quvchi (guruhi bilan). Bitta so'rovda — ro'yxat uchun */
export async function describeMany(prisma: PrismaService, ids: string[]) {
  const users = await prisma.user.findMany({ where: { id: { in: ids } }, select: personSelect });
  return new Map(
    users.map((u) => {
      const isParent = u.parentLinks.length > 0;
      const students = isParent
        ? u.parentLinks.map((l) => ({ studentId: l.student.id, name: fullName(l.student.user), groupName: l.student.group?.name ?? null }))
        : u.student
          ? [{ studentId: u.student.id, name: fullName(u), groupName: u.student.group?.name ?? null }]
          : [];
      const about = isParent ? students.map((s) => (s.groupName ? `${s.name}, ${s.groupName}` : s.name)).join("; ") : (students[0]?.groupName ?? null);
      return [u.id, { ...u, name: fullName(u), role: isParent ? ("PARENT" as const) : ("STUDENT" as const), students, about }] as const;
    }),
  );
}

/** «Yangi xabar»: botga kirgan istalgan odam (xodimlardan tashqari) — ism, @username, telefon yoki farzand ismi bo'yicha */
export async function searchPeople(prisma: PrismaService, q: string): Promise<ChatPerson[]> {
  const byUser = userSearchWhere(q);
  if (!byUser) return [];
  const rows = await prisma.user.findMany({
    where: {
      telegramId: { not: null },
      role: { notIn: [...STAFF_ROLES] },
      OR: [byUser, { parentLinks: { some: { status: { not: "REJECTED" }, student: { user: byUser } } } }],
    },
    select: { id: true },
    take: 30,
    orderBy: [{ lastBotAt: { sort: "desc", nulls: "last" } }],
  });
  const people = await describeMany(
    prisma,
    rows.map((r) => r.id),
  );
  return rows.flatMap((r) => {
    const p = people.get(r.id);
    return p ? [{ userId: p.id, name: p.name, role: p.role, about: p.about, username: p.username }] : [];
  });
}
