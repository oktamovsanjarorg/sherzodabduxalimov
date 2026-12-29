import { ESSAY_MAX_SCORE, formatScore, formatSum, type ChatMessageView } from "@onatili/shared";
import { receiptTitle } from "../billing/month-income";
import type { PrismaService } from "../prisma/prisma.service";

/**
 * O'quvchi (yoki ota-ona) ilovada va botda nima qilgani — bazadagi tarixdan, Telegram «xizmat xabarlari» kabi.
 * Bot jurnali (ChatMessage, via system) faqat 2026-12-09 dan yig'iladi; bu esa o'tmishni ham ko'rsatadi.
 * Hech narsa yozilmaydi: faqat o'qiladi
 */

const TAKE = 40;
const DAY = 86_400_000;

const ev = (id: string, at: Date, text: string, problem = false, direction: "IN" | "OUT" = "IN"): ChatMessageView => ({
  id: `ev:${id}`,
  direction,
  text,
  mediaKind: null,
  authorName: null,
  via: "event",
  problem,
  createdAt: at.toISOString(),
});
const quote = (s: string, n = 60) => `«${s.length > n ? `${s.slice(0, n)}…` : s}»`;

async function essays(prisma: PrismaService, userId: string) {
  const rows = await prisma.essay.findMany({
    where: { userId, enteredById: null, status: { not: "DRAFT" } },
    orderBy: { createdAt: "desc" },
    take: TAKE,
    select: {
      id: true,
      prompt: true,
      mode: true,
      status: true,
      createdAt: true,
      updatedAt: true,
      reviews: { select: { source: true, totalScore: true, createdAt: true } },
    },
  });
  return rows.flatMap((e) => [
    ev(`e:${e.id}`, e.createdAt, `📝 Esse yubordi${e.mode === "TEACHER" ? " (ustoz tekshiruviga)" : ""}: ${quote(e.prompt)}`),
    ...(e.status === "AI_FAILED" ? [ev(`ef:${e.id}`, e.updatedAt, `⚠️ Esse AI tekshiruvida xato: ${quote(e.prompt, 40)}`, true, "OUT")] : []),
    ...e.reviews.map((r, i) =>
      ev(
        `er:${e.id}:${i}`,
        r.createdAt,
        `${r.source === "TEACHER" ? "✅ Ustoz baholadi" : "🤖 AI baholadi"}: ${formatScore(r.totalScore)}/${ESSAY_MAX_SCORE}`,
        false,
        "OUT",
      ),
    ),
  ]);
}

async function learning(prisma: PrismaService, userId: string) {
  const [attempts, lessons] = await Promise.all([
    prisma.attempt.findMany({
      where: { userId, status: { in: ["SUBMITTED", "EXPIRED"] } },
      orderBy: { startedAt: "desc" },
      take: TAKE,
      select: { id: true, startedAt: true, finishedAt: true, score: true, maxScore: true, test: { select: { title: true } } },
    }),
    prisma.lessonProgress.findMany({
      where: { userId },
      orderBy: { updatedAt: "desc" },
      take: TAKE,
      select: { lessonId: true, updatedAt: true, completedAt: true, lesson: { select: { title: true } } },
    }),
  ]);
  return [
    ...attempts.map((a) => {
      const pct = a.maxScore ? Math.round(((a.score ?? 0) / a.maxScore) * 100) : null;
      return ev(`a:${a.id}`, a.finishedAt ?? a.startedAt, `🧪 Test ishladi: ${quote(a.test.title)}${pct === null ? "" : ` — ${pct}%`}`);
    }),
    ...lessons.map((l) =>
      ev(`l:${l.lessonId}`, l.completedAt ?? l.updatedAt, `${l.completedAt ? "✅ Darsni tugatdi" : "📚 Dars ochdi"}: ${quote(l.lesson.title)}`),
    ),
  ];
}

async function money(prisma: PrismaService, userId: string) {
  const pays = await prisma.payment.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: TAKE,
    select: { id: true, amountUzs: true, status: true, createdAt: true, updatedAt: true, reviewNote: true, isGroupFee: true, plan: { select: { name: true } } },
  });
  return pays.flatMap((p) => [
    ev(`p:${p.id}`, p.createdAt, `💳 Toʻlov cheki yubordi: ${formatSum(p.amountUzs)} soʻm (${receiptTitle(p)})`),
    ...(p.status === "APPROVED" ? [ev(`pa:${p.id}`, p.updatedAt, "✅ Toʻlov tasdiqlandi", false, "OUT")] : []),
    ...(p.status === "REJECTED" ? [ev(`pr:${p.id}`, p.updatedAt, `❌ Toʻlov rad etildi${p.reviewNote ? `: ${p.reviewNote}` : ""}`, true, "OUT")] : []),
  ]);
}

async function account(prisma: PrismaService, userId: string) {
  const [u, links, failed] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { botJoinedAt: true } }),
    prisma.parentLink.findMany({
      where: { parentId: userId },
      select: { id: true, status: true, createdAt: true, reviewedAt: true, rejectReason: true, student: { select: { user: { select: { firstName: true } } } } },
    }),
    prisma.announcementRecipient.findMany({
      where: { userId, status: { in: ["BLOCKED", "FAILED"] } },
      orderBy: { announcement: { sentAt: "desc" } },
      take: 10,
      select: { id: true, status: true, error: true, sentAt: true, announcement: { select: { title: true, sentAt: true, createdAt: true } } },
    }),
  ]);
  return [
    ...(u?.botJoinedAt ? [ev("join", u.botJoinedAt, "👋 Botga kirdi")] : []),
    ...links.flatMap((l) => [
      ev(`pl:${l.id}`, l.createdAt, `👨‍👩‍👦 Ota-ona boʻlib ulanish soʻrovi: ${l.student.user.firstName}`),
      ...(l.reviewedAt && l.status !== "PENDING"
        ? [
            ev(
              `plr:${l.id}`,
              l.reviewedAt,
              l.status === "APPROVED" ? "✅ Ota-ona tasdiqlandi" : `❌ Ota-ona soʻrovi rad etildi${l.rejectReason ? `: ${l.rejectReason}` : ""}`,
              l.status === "REJECTED",
              "OUT",
            ),
          ]
        : []),
    ]),
    ...failed.map((f) =>
      ev(
        `ar:${f.id}`,
        f.sentAt ?? f.announcement.sentAt ?? f.announcement.createdAt,
        `⚠️ Eʼlon yetkazilmadi${f.announcement.title ? ` (${quote(f.announcement.title, 40)})` : ""}: ${f.status === "BLOCKED" ? "odam botni bloklagan yoki oʻchirgan" : (f.error ?? "xato")}`,
        true,
        "OUT",
      ),
    ),
  ];
}

/** Bitta odamning faolligi (eskisi birinchi). withMoney: to'lov huquqi yo'q xodimga summa va rad etish sababi ko'rinmaydi */
export async function activityFor(prisma: PrismaService, userId: string, withMoney: boolean): Promise<ChatMessageView[]> {
  const parts = await Promise.all([essays(prisma, userId), learning(prisma, userId), withMoney ? money(prisma, userId) : [], account(prisma, userId)]);
  return parts.flat().sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

const LABEL = { essay: "📝 Esse yubordi", attempt: "🧪 Test ishladi", lesson: "📚 Dars ochdi", payment: "💳 Toʻlov cheki yubordi" } as const;

/** Ro'yxat uchun: so'nggi kunlarda ilovada faol bo'lganlar (userId -> oxirgi faollik payti va turi) */
export async function recentActivity(prisma: PrismaService, days = 14) {
  const since = new Date(Date.now() - days * DAY);
  const [es, at, ls, ps] = await Promise.all([
    prisma.essay.groupBy({ by: ["userId"], where: { enteredById: null, createdAt: { gte: since } }, _max: { createdAt: true } }),
    prisma.attempt.groupBy({ by: ["userId"], where: { finishedAt: { gte: since } }, _max: { finishedAt: true } }),
    prisma.lessonProgress.groupBy({ by: ["userId"], where: { updatedAt: { gte: since } }, _max: { updatedAt: true } }),
    prisma.payment.groupBy({ by: ["userId"], where: { createdAt: { gte: since } }, _max: { createdAt: true } }),
  ]);
  const out = new Map<string, { at: Date; label: string }>();
  const add = (userId: string, at: Date | null, label: string) => {
    const cur = out.get(userId);
    if (at && (!cur || at > cur.at)) out.set(userId, { at, label });
  };
  es.forEach((r) => add(r.userId, r._max.createdAt, LABEL.essay));
  at.forEach((r) => add(r.userId, r._max.finishedAt, LABEL.attempt));
  ls.forEach((r) => add(r.userId, r._max.updatedAt, LABEL.lesson));
  ps.forEach((r) => add(r.userId, r._max.createdAt, LABEL.payment));
  return out;
}

/** Oxirgi 7 kunda muammosi bo'lganlar: yetkazilmagan xabar, bot xatosi, AI xatosi, yetkazilmagan e'lon */
export async function problemUsers(prisma: PrismaService, days = 7) {
  const since = new Date(Date.now() - days * DAY);
  const [msgs, ess, ann] = await Promise.all([
    prisma.chatMessage.groupBy({ by: ["userId"], where: { problem: true, createdAt: { gte: since } } }),
    prisma.essay.groupBy({ by: ["userId"], where: { status: "AI_FAILED", updatedAt: { gte: since } } }),
    prisma.announcementRecipient.groupBy({ by: ["userId"], where: { status: { in: ["BLOCKED", "FAILED"] }, sentAt: { gte: since } } }),
  ]);
  return new Set([...msgs, ...ess, ...ann].map((r) => r.userId));
}
