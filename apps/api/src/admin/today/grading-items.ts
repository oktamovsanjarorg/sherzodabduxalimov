import { ESSAY_MAX_SCORE, type GradingItem } from "@onatili/shared";
import type { PrismaService } from "../../prisma/prisma.service";

const TEACHER = { source: "TEACHER" as const };
const name = (u: { firstName: string; lastName: string | null }) => [u.firstName, u.lastName].filter(Boolean).join(" ");
const aiTotal = (ai: unknown): number | null => {
  const t = (ai as { total?: unknown } | null)?.total;
  return typeof t === "number" ? t : null;
};

/** Qog'oz sinov yozma ishi: varag'i bor, ball hali kiritilmagan */
async function testItems(prisma: PrismaService, take: number): Promise<GradingItem[]> {
  const rows = await prisma.externalResult.findMany({
    where: { testScore: { not: null }, essayScore: null, essay: { imageUrls: { isEmpty: false } } },
    orderBy: { essay: { createdAt: "asc" } },
    take,
    select: {
      id: true,
      name: true,
      test: { select: { title: true } },
      student: { select: { user: { select: { firstName: true, lastName: true } } } },
      essay: { select: { imageUrls: true, createdAt: true, ai: true, status: true } },
    },
  });
  return rows.flatMap((r) =>
    r.essay
      ? [
          {
            kind: "test" as const,
            group: "TEST" as const,
            id: r.id,
            name: r.student ? name(r.student.user) : r.name,
            where: r.test.title,
            pages: r.essay.imageUrls.length,
            since: r.essay.createdAt.toISOString(),
            ai: aiTotal(r.essay.ai),
            aiFailed: r.essay.status === "FAILED",
          },
        ]
      : [],
  );
}

/** Guruh essesi va ustozga yuborilgan esselar (ikkalasi ham Essay) */
async function essayItems(prisma: PrismaService, take: number): Promise<GradingItem[]> {
  const rows = await prisma.essay.findMany({
    where: {
      OR: [
        { batchId: { not: null }, reviews: { none: TEACHER }, AND: [{ OR: [{ imageUrls: { isEmpty: false } }, { text: { not: null } }] }] },
        { mode: "TEACHER", status: "SUBMITTED" },
      ],
    },
    orderBy: { updatedAt: "asc" },
    take,
    select: {
      id: true,
      prompt: true,
      batchId: true,
      imageUrls: true,
      status: true,
      updatedAt: true,
      user: { select: { firstName: true, lastName: true } },
      batch: { select: { groupName: true } },
      reviews: { where: { source: "AI" }, select: { totalScore: true }, take: 1 },
    },
  });
  return rows.map((e) => ({
    kind: "essay" as const,
    group: e.batchId ? ("GROUP_ESSAY" as const) : ("SENT" as const),
    id: e.id,
    name: name(e.user),
    where: e.batch?.groupName ?? e.prompt,
    pages: e.imageUrls.length,
    since: e.updatedAt.toISOString(),
    ai: e.reviews[0]?.totalScore ?? null,
    aiFailed: e.status === "AI_FAILED",
  }));
}

async function mockItems(prisma: PrismaService, take: number): Promise<GradingItem[]> {
  const rows = await prisma.attemptAnswer.findMany({
    where: { question: { type: "ESSAY" }, points: null, textAnswer: { not: null }, attempt: { status: { in: ["SUBMITTED", "EXPIRED"] } } },
    orderBy: { attempt: { finishedAt: "asc" } },
    take,
    select: {
      attemptId: true,
      questionId: true,
      answeredAt: true,
      attempt: { select: { finishedAt: true, user: { select: { firstName: true, lastName: true } }, test: { select: { title: true } } } },
    },
  });
  return rows.map((r) => ({
    kind: "mock" as const,
    group: "MOCK" as const,
    id: `${r.attemptId}:${r.questionId}`,
    name: name(r.attempt.user),
    where: r.attempt.test.title,
    pages: 0,
    since: (r.attempt.finishedAt ?? r.answeredAt).toISOString(),
    ai: null,
    aiFailed: false,
  }));
}

/** Navbatdagi eng eski ishlar (barcha manbadan), eng eskisi birinchi. Ro'yxat qatorlari uchun: ism, qayerdan, AI taxmini */
export async function gradingItems(prisma: PrismaService, limit = 60): Promise<{ items: GradingItem[]; max: number }> {
  const [t, e, m] = await Promise.all([testItems(prisma, limit), essayItems(prisma, limit), mockItems(prisma, limit)]);
  const items = [...t, ...e, ...m].sort((a, b) => a.since.localeCompare(b.since)).slice(0, limit);
  return { items, max: ESSAY_MAX_SCORE };
}
