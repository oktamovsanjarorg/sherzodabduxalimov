import type { Prisma, PrismaClient, Role } from "@onatili/db";
import {
  ANNOUNCE_MODE_LABELS,
  ANNOUNCE_NAMES_MAX,
  ANNOUNCE_ROLE_LABELS,
  announceAudience,
  type AnnounceAudience,
  type AnnounceMode,
  type AnnouncePreview,
  STUDENT_TAG_LABELS,
} from "@onatili/shared";
import { finishedWhere } from "../billing/finished";
import { stateWhere } from "../students/student-state";
import { tagsWhere } from "../students/student-tags";

export interface Target {
  userId: string;
  chatId: bigint | null;
  role: Role;
  name: string;
}

const userSelect = { id: true, telegramId: true, firstName: true, lastName: true, role: true } as const;
type U = Prisma.UserGetPayload<{ select: typeof userSelect }>;

/** DB'dagi JSON'ni (eski yoki buzuq bo'lsa ham) xavfsiz o'qish */
export function readAudience(json: unknown): AnnounceAudience {
  const r = announceAudience.safeParse(json);
  return r.success ? r.data : { roles: [], groupIds: [], modes: [], tags: [], onlyAccepted: true, userIds: [] };
}

/** Guruhda / online / guruhsiz: holat ro'yxatdagi bilan bir xil hisoblanadi. Ko'rib chiqilmagan yangilar hech biriga kirmaydi */
const MODE_WHERE: Record<AnnounceMode, Prisma.StudentProfileWhereInput> = {
  OFFLINE: stateWhere.GROUP,
  ONLINE: stateWhere.ONLINE,
  NO_GROUP: stateWhere.NO_GROUP,
};

const fullName = (u: { firstName: string; lastName: string | null }) => [u.firstName, u.lastName].filter(Boolean).join(" ");

/** Guruh, holat va belgi filtriga mos o'quvchilar. Ota-onalar ham shular orqali topiladi */
async function studentsWhere(prisma: PrismaClient, a: AnnounceAudience): Promise<Prisma.StudentProfileWhereInput> {
  const accepted: Prisma.StudentProfileWhereInput = a.onlyAccepted ? { acceptedAt: { not: null } } : {};
  return {
    AND: [
      a.groupIds.length ? { groupId: { in: a.groupIds } } : {},
      a.modes.length ? { OR: a.modes.map((m) => MODE_WHERE[m]) } : {},
      a.tags.length ? await tagsWhere(prisma, a.tags, accepted) : accepted,
      { user: { isBlocked: false } },
    ],
    // O'qishni tugatganlarga (va ota-onasiga) umumiy e'lon bormaydi; nomma-nom tanlansa boradi
    NOT: finishedWhere,
  };
}

/** Faqat ota-onalarga yozilganda: ota-onasi umuman ulanmagan o'quvchilar (ular ham «botga kirmagan» bo'lib ko'rinsin) */
async function withoutParent(prisma: PrismaClient, student: Prisma.StudentProfileWhereInput): Promise<Target[]> {
  const rows = await prisma.studentProfile.findMany({
    where: { AND: [student, { user: { role: "STUDENT" } }, { parents: { none: { status: "APPROVED" } } }] },
    select: { id: true, user: { select: { firstName: true, lastName: true } } },
    orderBy: { user: { firstName: "asc" } },
  });
  return rows.map((s) => ({ userId: `parent-of:${s.id}`, chatId: null, role: "PARENT", name: `${fullName(s.user)} (ota-onasi)` }));
}

/**
 * Auditoriyani aniq odamlar ro'yxatiga aylantiradi. Har bir odam bir marta (birinchi mos kelgan roli bilan).
 * Bloklangan foydalanuvchilar kirmaydi. Guruh/holat/belgi filtri o'quvchilarga va ularning ota-onalariga ta'sir qiladi.
 * chatId null: mos keladi, lekin xabar yetib bormaydi.
 */
export async function resolveAudience(prisma: PrismaClient, a: AnnounceAudience): Promise<Target[]> {
  const student = await studentsWhere(prisma, a);
  const out = new Map<string, Target>();
  const add = (users: U[], role?: Role) => {
    for (const u of users) {
      if (!out.has(u.id)) out.set(u.id, { userId: u.id, chatId: u.telegramId, role: role ?? u.role, name: fullName(u) });
    }
  };
  const orderBy = { firstName: "asc" } as const;
  const toStudents = a.roles.includes("STUDENT");
  if (toStudents) {
    add(await prisma.user.findMany({ where: { role: "STUDENT", isBlocked: false, student: { is: student } }, select: userSelect, orderBy }), "STUDENT");
  }
  if (a.roles.includes("PARENT")) {
    add(
      await prisma.user.findMany({ where: { isBlocked: false, parentLinks: { some: { status: "APPROVED", student } } }, select: userSelect, orderBy }),
      "PARENT",
    );
    if (!toStudents) for (const t of await withoutParent(prisma, student)) out.set(t.userId, t);
  }
  if (a.roles.includes("ASSISTANT")) {
    add(await prisma.user.findMany({ where: { role: { in: ["ASSISTANT", "TEACHER"] }, isBlocked: false }, select: userSelect, orderBy }));
  }
  if (a.userIds.length) add(await prisma.user.findMany({ where: { id: { in: a.userIds }, isBlocked: false }, select: userSelect, orderBy }));
  return [...out.values()];
}

export function previewOf(targets: Target[]): AnnouncePreview {
  const reach = targets.filter((t) => t.chatId !== null);
  const byRole: AnnouncePreview["byRole"] = {};
  for (const t of reach) {
    const k = t.role === "STUDENT" || t.role === "PARENT" || t.role === "TEACHER" ? t.role : "ASSISTANT";
    byRole[k] = (byRole[k] ?? 0) + 1;
  }
  const names = (list: Target[]) => list.slice(0, ANNOUNCE_NAMES_MAX).map((t) => t.name);
  return {
    reachable: reach.length,
    noTelegram: targets.length - reach.length,
    byRole,
    sample: names(reach).slice(0, 8),
    names: names(reach),
    missing: names(targets.filter((t) => t.chatId === null)),
  };
}

/** Ro'yxatda ko'rsatish uchun qisqa tavsif: «O'quvchilar, Ota-onalar · 9-A guruh · guruhda · +2 kishi» */
export function audienceLabel(a: AnnounceAudience, groupNames: Map<string, string>): string {
  const parts: string[] = [];
  if (a.roles.length) parts.push(a.roles.map((r) => ANNOUNCE_ROLE_LABELS[r]).join(", "));
  const filtered = a.roles.some((r) => r !== "ASSISTANT");
  if (filtered && a.groupIds.length) {
    const names = a.groupIds.map((id) => groupNames.get(id)).filter(Boolean);
    parts.push(names.length && names.length <= 2 ? names.join(", ") : `${a.groupIds.length} ta guruh`);
  }
  if (filtered && a.modes.length) parts.push(a.modes.map((m) => ANNOUNCE_MODE_LABELS[m].toLowerCase()).join(", "));
  if (filtered && a.tags.length) parts.push(a.tags.map((t) => STUDENT_TAG_LABELS[t].toLowerCase()).join(", "));
  if (a.userIds.length) parts.push(a.roles.length ? `+${a.userIds.length} kishi` : `${a.userIds.length} kishi`);
  return parts.join(" · ");
}
