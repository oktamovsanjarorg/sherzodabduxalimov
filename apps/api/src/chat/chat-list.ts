import type { Prisma } from "@onatili/db";
import { STAFF_ROLES, type ChatListQuery, type ChatThreadRow } from "@onatili/shared";
import type { PrismaService } from "../prisma/prisma.service";
import { tagsWhere } from "../students/student-tags";
import { userSearchWhere } from "../users/user-search";
import { problemUsers, recentActivity } from "./chat-activity";
import { describeMany } from "./chat-people";
import { previewOf } from "./chat.service";

const LIMIT = 300;
const LINKED = { status: { not: "REJECTED" } } satisfies Prisma.ParentLinkWhereInput;

/** Qidiruv, papka va filtr: har biri odamning o'ziga yoki farzandiga qaraydi */
async function whoWhere(prisma: PrismaService, f: ChatListQuery): Promise<Prisma.UserWhereInput> {
  const match = f.q.trim() ? userSearchWhere(f.q) : null;
  const and: Prisma.UserWhereInput[] = match ? [{ OR: [match, { parentLinks: { some: { student: { user: match } } } }] }] : [];
  if (f.folder === "students") and.push({ parentLinks: { none: LINKED } });
  if (f.folder === "parents") and.push({ parentLinks: { some: LINKED } });
  if (f.groupId || f.tags.length) {
    const student: Prisma.StudentProfileWhereInput = {
      AND: [f.groupId ? { groupId: f.groupId } : {}, f.tags.length ? await tagsWhere(prisma, f.tags) : {}],
    };
    and.push({ OR: [{ student: { is: student } }, { parentLinks: { some: { ...LINKED, student } } }] });
  }
  return { AND: and };
}

/** Har odamning oxirgi vaqti. Bot xabari (masalan, hammaga e'lon) faqat boshqa narsa bo'lmasa: aks holda e'lon ro'yxatni aralashtirib yuborardi */
async function lastTimes(prisma: PrismaService, who: Prisma.UserWhereInput, f: ChatListQuery) {
  const waiting = f.folder === "waiting";
  const times = (where: Prisma.ChatMessageWhereInput) =>
    prisma.chatMessage.groupBy({
      by: ["userId"],
      where: { ...where, user: who },
      _max: { createdAt: true },
      orderBy: { _max: { createdAt: "desc" } },
      take: LIMIT,
    });
  const [human, system, activity] = await Promise.all([
    times(waiting ? { direction: "IN", handledAt: null } : { via: { not: "system" } }),
    waiting ? [] : times({ via: "system" }),
    waiting ? new Map<string, { at: Date; label: string }>() : recentActivity(prisma),
  ]);
  const last = new Map<string, Date>(human.map((g) => [g.userId, g._max.createdAt ?? new Date(0)]));
  for (const [id, a] of activity) if (a.at > (last.get(id) ?? new Date(0))) last.set(id, a.at);
  for (const g of system) if (!last.has(g.userId)) last.set(g.userId, g._max.createdAt ?? new Date(0));
  return { last, activity };
}

/**
 * «Xabarlar» ro'yxati (Telegram kabi): yozishmasi bor yoki so'nggi 14 kunda ilovada faol bo'lgan har bir odam,
 * eng yangisi tepada. Javob kutayotganlar alohida papkada
 */
export async function chatList(prisma: PrismaService, query: ChatListQuery): Promise<ChatThreadRow[]> {
  const who = await whoWhere(prisma, query);
  const [{ last, activity }, problems] = await Promise.all([lastTimes(prisma, who, query), problemUsers(prisma)]);
  let ids = [...last.keys()];
  if (query.problems) ids = ids.filter((id) => problems.has(id)).concat(query.folder === "waiting" ? [] : [...problems].filter((id) => !last.has(id)));
  // Faollik va muammo ro'yxatidagilar ham filtrga va «xodim emas» shartiga mos bo'lsin
  const allowed = await prisma.user.findMany({ where: { AND: [{ id: { in: ids }, role: { notIn: [...STAFF_ROLES] } }, who] }, select: { id: true } });
  ids = allowed
    .map((u) => u.id)
    .sort((a, b) => (last.get(b)?.getTime() ?? 0) - (last.get(a)?.getTime() ?? 0))
    .slice(0, LIMIT);

  const [waiting, lasts, people] = await Promise.all([
    prisma.chatMessage.groupBy({ by: ["userId"], where: { userId: { in: ids }, direction: "IN", handledAt: null }, _count: true }),
    // Odamlar yozgan oxirgi xabar (botning «yetkazildi»si savolni yashirmasin); bo'lmasa bot xabari
    prisma.chatMessage
      .findMany({ where: { userId: { in: ids }, via: { not: "system" } }, orderBy: { createdAt: "desc" }, distinct: ["userId"] })
      .then(async (human) => {
        const rest = ids.filter((id) => !human.some((m) => m.userId === id));
        const sys = rest.length
          ? await prisma.chatMessage.findMany({ where: { userId: { in: rest } }, orderBy: { createdAt: "desc" }, distinct: ["userId"] })
          : [];
        return new Map([...human, ...sys].map((m) => [m.userId, m]));
      }),
    describeMany(prisma, ids),
  ]);
  const rows = ids.flatMap((id): ChatThreadRow[] => {
    const p = people.get(id);
    if (!p) return [];
    const m = lasts.get(id);
    const a = activity.get(id);
    // Ilovadagi faollik yozishmadan yangiroq bo'lsa, ro'yxatda shu ko'rinadi
    const useActivity = a && (!m || a.at > m.createdAt);
    return [
      {
        userId: id,
        name: p.name,
        role: p.role,
        about: p.about,
        note: p.note,
        lastText: (useActivity ? a.label : m ? previewOf(m) : "Faollik").slice(0, 140),
        lastAt: (useActivity ? a.at : (m?.createdAt ?? last.get(id) ?? new Date(0))).toISOString(),
        lastDirection: useActivity || !m ? "IN" : m.direction,
        waiting: waiting.find((w) => w.userId === id)?._count ?? 0,
        problem: problems.has(id),
      },
    ];
  });
  return rows.sort((a, b) => b.lastAt.localeCompare(a.lastAt));
}
