import type { Prisma } from "@onatili/db";
import type { PrismaService } from "../prisma/prisma.service";

type Criterion = { key: string; score: number; comment: string | null };
export interface TeacherReviewData {
  criteria: Criterion[];
  special: string | null | undefined;
  totalScore: number;
  feedback: string | null | undefined;
}

const prevSelect = {
  totalScore: true,
  special: true,
  criteria: true,
  feedback: true,
  reviewerId: true,
  createdAt: true,
} satisfies Prisma.EssayReviewSelect;
export type PrevReview = Prisma.EssayReviewGetPayload<{ select: typeof prevSelect }>;

/** jsonb kalitlar tartibini o'zgartiradi: mezonlar band, ball va izoh bo'yicha solishtiriladi */
const bands = (c: unknown) => JSON.stringify((Array.isArray(c) ? (c as Criterion[]) : []).map((x) => [x.key, x.score, x.comment ?? null]));

function sameReview(prev: PrevReview, actorId: string, d: TeacherReviewData): boolean {
  return (
    prev.reviewerId === actorId &&
    prev.totalScore === d.totalScore &&
    (prev.special ?? null) === (d.special ?? null) &&
    (prev.feedback ?? null) === (d.feedback ?? null) &&
    bands(prev.criteria) === bands(d.criteria)
  );
}

/**
 * Ustoz bahosini yozadi: eski ustoz bahosi almashtiriladi. «Baholash» ikki marta bosilsa (parallel so'rov)
 * esse bo'yicha qulf ostida bajariladi, shuning uchun baho bitta qoladi. Xuddi shu baho qayta kelsa hech
 * narsa yozilmaydi va `null` qaytadi (xabar va audit ham takrorlanmaydi). Aks holda — oldingi baho.
 */
export async function writeTeacherReview(
  prisma: PrismaService,
  p: { id: string; actorId: string; data: TeacherReviewData; setReviewed: boolean },
): Promise<{ prev: PrevReview | null } | null> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`essay-review:${p.id}`}))`;
    const prev = await tx.essayReview.findFirst({
      where: { essayId: p.id, source: "TEACHER" },
      orderBy: { createdAt: "desc" },
      select: prevSelect,
    });
    if (prev && sameReview(prev, p.actorId, p.data)) return null;
    await tx.essayReview.deleteMany({ where: { essayId: p.id, source: "TEACHER" } });
    await tx.essayReview.create({
      data: { essayId: p.id, source: "TEACHER", reviewerId: p.actorId, ...p.data },
    });
    // AI baholagan esse holatini saqlaydi; AI'siz baholangani «ustoz baholadi» bo'ladi
    if (p.setReviewed) await tx.essay.update({ where: { id: p.id }, data: { status: "REVIEWED", error: null } });
    return { prev };
  });
}
