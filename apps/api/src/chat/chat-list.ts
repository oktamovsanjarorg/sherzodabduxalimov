import { STAFF_ROLES, type ChatListFilter, type ChatThreadRow } from "@onatili/shared";
import type { PrismaService } from "../prisma/prisma.service";
import { userSearchWhere } from "../users/user-search";
import { problemUsers, recentActivity } from "./chat-activity";
import { describeMany } from "./chat-people";
import { previewOf } from "./chat.service";

const LIMIT = 300;

/**
 * «Xabarlar» ro'yxati (Telegram kabi): yozishmasi bor yoki so'nggi 14 kunda ilovada faol bo'lgan har bir odam,
 * eng yangisi tepada. Javob kutayotganlar birinchi. Filtr: hammasi / javob kutmoqda / muammolar
 */
export async function chatList(prisma: PrismaService, q: string | undefined, filter: ChatListFilter): Promise<ChatThreadRow[]> {
  const match = q?.trim() ? userSearchWhere(q) : null;
  const who = match ? { OR: [match, { parentLinks: { some: { student: { user: match } } } }] } : {};
  const [groups, activity, problems] = await Promise.all([
    prisma.chatMessage.groupBy({
      by: ["userId"],
      where: { ...(filter === "waiting" ? { direction: "IN", handledAt: null } : {}), ...(match ? { user: who } : {}) },
      _max: { createdAt: true },
      orderBy: { _max: { createdAt: "desc" } },
      take: LIMIT,
    }),
    filter === "waiting" ? Promise.resolve(new Map<string, { at: Date; label: string }>()) : recentActivity(prisma),
    problemUsers(prisma),
  ]);
  const last = new Map<string, Date>(groups.map((g) => [g.userId, g._max.createdAt ?? new Date(0)]));
  for (const [id, a] of activity) if (a.at > (last.get(id) ?? new Date(0))) last.set(id, a.at);
  let ids = [...last.keys()];
  if (filter === "problems") ids = ids.filter((id) => problems.has(id)).concat([...problems].filter((id) => !last.has(id)));
  // Faollik va muammo ro'yxatidagilar ham qidiruvga va «xodim emas» shartiga mos bo'lsin
  const allowed = await prisma.user.findMany({ where: { id: { in: ids }, role: { notIn: [...STAFF_ROLES] }, ...who }, select: { id: true } });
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
        lastText: (useActivity ? a.label : m ? previewOf(m) : "Faollik").slice(0, 140),
        lastAt: (last.get(id) ?? new Date(0)).toISOString(),
        lastDirection: useActivity || !m ? "IN" : m.direction,
        waiting: waiting.find((w) => w.userId === id)?._count ?? 0,
        problem: problems.has(id),
      },
    ];
  });
  return rows.sort((a, b) => Number(b.waiting > 0) - Number(a.waiting > 0) || b.lastAt.localeCompare(a.lastAt));
}
