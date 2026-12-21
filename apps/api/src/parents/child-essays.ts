import { ESSAY_MAX_SCORE, ESSAY_RUBRIC, type ChildDetail, type ChildEssay } from "@onatili/shared";
import { visibleToStudent } from "../essays/visibility";
import type { StoredReview } from "../external/offline-essay-runner";
import type { PrismaService } from "../prisma/prisma.service";

/** Offline test essesi 24 ballik mezon bo'yicha */
const TEST_ESSAY_MAX = 24;

interface Criterion {
  label?: string;
  score?: number;
  max?: number;
  comment?: string | null;
}

const bandsOf = (criteria: unknown) =>
  (Array.isArray(criteria) ? (criteria as Criterion[]) : []).map((c) => ({
    label: c.label ?? "",
    score: c.score ?? 0,
    max: c.max ?? 0,
    comment: c.comment ?? null,
  }));

/**
 * Farzandning esselari: ustoz bahosi bo'lsa — u; bo'lmasa AI taxmini (aniq yorliq bilan, yakuniy baho emas).
 * Ustoz kiritgan va guruh esselari o'quvchiga ko'rinadigan qoidalar bo'yicha (visibleToStudent). Offline test yozma ishi — faqat umumiy natijasi yuborilgan testdan
 */
export async function childEssays(prisma: PrismaService, studentId: string, userId: string): Promise<ChildEssay[]> {
  const [own, tests] = await Promise.all([
    prisma.essay.findMany({
      // AND: ikkala shart ham OR — obyektga yoyilsa ikkinchisi birinchisini (ko'rinish qoidasini) yozib yuborardi
      where: { userId, AND: [visibleToStudent, { OR: [{ reviews: { some: { source: "TEACHER" } } }, { status: "AI_CHECKED" }] }] },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: {
        id: true,
        prompt: true,
        createdAt: true,
        reviews: { orderBy: { createdAt: "desc" }, select: { source: true, totalScore: true, feedback: true, criteria: true, special: true } },
      },
    }),
    prisma.externalResult.findMany({
      where: { studentId, essayScore: { not: null }, test: { essayPublishedAt: { not: null } } },
      orderBy: { test: { takenAt: "desc" } },
      take: 20,
      select: { id: true, essayScore: true, submittedAt: true, test: { select: { title: true, takenAt: true } }, essay: { select: { review: true } } },
    }),
  ]);
  const fromOwn = own.flatMap((e): ChildEssay[] => {
    const r = e.reviews.find((x) => x.source === "TEACHER") ?? e.reviews.find((x) => x.source === "AI" && !x.special);
    if (!r) return [];
    return [
      {
        id: e.id,
        source: r.source === "TEACHER" ? "teacher" : "ai",
        kind: "essay",
        title: e.prompt,
        score: r.totalScore,
        max: ESSAY_MAX_SCORE,
        date: e.createdAt.toISOString(),
        comment: r.feedback,
        bands: bandsOf(r.criteria),
        resultId: null,
      },
    ];
  });
  const fromTests = tests.map((t): ChildEssay => {
    const rv = t.essay?.review as StoredReview | null | undefined;
    // Ustoz tahlili faqat natijadagi ball aynan shu tahlildan bo'lsa ko'rsatiladi
    const shown = rv && rv.total === t.essayScore ? rv : null;
    return {
      id: t.id,
      source: "teacher",
      kind: "test",
      title: t.test.title,
      score: t.essayScore ?? 0,
      max: TEST_ESSAY_MAX,
      date: (t.submittedAt ?? t.test.takenAt ?? new Date(0)).toISOString(),
      comment: shown?.comment ?? null,
      bands:
        shown && !shown.special
          ? ESSAY_RUBRIC.map((c) => ({ label: c.label, score: shown.scores[c.key] ?? 0, max: c.max, comment: shown.comments?.[c.key] ?? null }))
          : [],
      resultId: t.id,
    };
  });
  return [...fromOwn, ...fromTests].sort((a, b) => b.date.localeCompare(a.date));
}

/** Topshirilgan, lekin ustoz hali e'lon qilmagan testlar: ota-ona farzandi qatnashganini biladi, natija keyin */
export async function pendingTests(prisma: PrismaService, studentId: string): Promise<ChildDetail["pendingTests"]> {
  const rows = await prisma.externalResult.findMany({
    where: { studentId, test: { publishedAt: null } },
    orderBy: { test: { takenAt: "desc" } },
    take: 5,
    select: { id: true, submittedAt: true, test: { select: { title: true, takenAt: true } } },
  });
  return rows.map((r) => ({ id: r.id, title: r.test.title, takenAt: (r.submittedAt ?? r.test.takenAt)?.toISOString() ?? null }));
}
