import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import {
  ESSAY_RUBRIC,
  GOLD_MIN,
  essayAgreement,
  type RubricSnapshot,
  rubricScore,
  wordChanges,
  type OfflineEssayAgreement,
  type OfflineEssayConfirmInput,
} from "@onatili/shared";
import type { Prisma } from "@onatili/db";
import { PrismaService } from "../prisma/prisma.service";
import { ExternalEssayService } from "./external-essay.service";
import { aiSnapshot, offlineAiView, type StoredReview } from "./offline-essay-runner";
import { OfflineEssayService } from "./offline-essay.service";

/**
 * Ustozning offline esse bahosi (12 band) va AI bilan solishtiruv. Ustoz bahosi — yakuniy ball;
 * bandlari, o'sha paytdagi AI bahosi va tuzatilgan matn AI'ni o'lchash uchun saqlanadi.
 */
@Injectable()
export class OfflineEssayReviewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scores: ExternalEssayService,
    private readonly offline: OfflineEssayService,
  ) {}

  async confirm(actorId: string, resultId: string, d: OfflineEssayConfirmInput) {
    const r = await this.prisma.externalResult.findUnique({
      where: { id: resultId },
      select: {
        id: true,
        testId: true,
        testScore: true,
        essayScore: true,
        essay: { select: { id: true, status: true, ai: true, text: true, review: true, reviewedById: true } },
      },
    });
    if (!r) throw new NotFoundException("Natija topilmadi");
    if (r.testScore == null) throw new BadRequestException("Bu test Milliy sertifikat shkalasida emas: esse qo'shib bo'lmaydi");
    // Ball serverda bandlardan hisoblanadi (brauzer yuborgan jamiga ishonilmaydi)
    const rubric = rubricScore(
      d.special,
      Object.entries(d.scores).map(([key, score]) => ({ key, score })),
    );
    const ai = r.essay?.status === "CHECKED" ? aiSnapshot(offlineAiView(r.essay.ai)) : null;
    await this.scores.set(actorId, r.testId, [{ resultId, score: rubric.total }]);
    if (r.essay) {
      const review: StoredReview = {
        special: d.special,
        scores: d.special ? {} : Object.fromEntries(rubric.criteria.map((c) => [c.key, c.score])),
        total: rubric.total,
        ai,
        comment: d.comment || null,
        // Faqat rubrikadagi bandlar uchun, bo'sh izohsiz
        comments: d.special ? {} : Object.fromEntries(Object.entries(d.comments).filter(([k, c]) => c && ESSAY_RUBRIC.some((x) => x.key === k))),
      };
      // Tuzatilgan matn faqat AI o'qigan matn bo'lsa ma'noli (u bilan solishtiriladi)
      const transcript = r.essay.text && d.transcript?.trim() ? d.transcript : null;
      await this.prisma.externalEssay.update({
        where: { id: r.essay.id },
        data: { review: review as unknown as Prisma.InputJsonValue, reviewedById: actorId, reviewedAt: new Date(), transcript },
      });
    }
    await this.prisma.auditLog.create({
      data: {
        actorId,
        action: "external.essay.confirm",
        entity: "ExternalTest",
        entityId: r.testId,
        // Qayta baholansa: eski ball va bandlar shu yerda qoladi
        meta: {
          resultId,
          score: rubric.total,
          ai: ai?.total ?? null,
          prev: r.essayScore != null || r.essay?.review ? { score: r.essayScore, review: r.essay?.review ?? null, by: r.essay?.reviewedById ?? null } : null,
        } as unknown as Prisma.InputJsonValue,
      },
    });
    return this.offline.detail(resultId);
  }

  /**
   * Ustoz baholagan barcha esselar (offline va botdagi): AI umumiy ball va bandlarda qanchalik adashadi,
   * qo'lyozmani qanchalik to'g'ri o'qiydi (faqat offline: ustoz matnni tuzatgan bo'lsa).
   * Ustoz AI'siz baholagan esse keyin AI'ga yuborilsa ham juftlik bo'ladi («ko'r» solishtiruv: blind).
   */
  async agreement(): Promise<OfflineEssayAgreement> {
    const rows = await this.prisma.externalEssay.findMany({
      where: { reviewedAt: { not: null } },
      select: { review: true, text: true, transcript: true, status: true, ai: true },
    });
    let blind = 0;
    const pairs: { ai: RubricSnapshot; teacher: RubricSnapshot }[] = rows.flatMap((e) => {
      const r = e.review as StoredReview | null;
      if (!r) return [];
      if (r.ai) return [{ ai: r.ai, teacher: r }];
      // AI ustoz baholagandan keyin ishlagan: ustoz AI bahosini ko'rmagan — eng toza solishtiruv
      const late = e.status === "CHECKED" ? aiSnapshot(offlineAiView(e.ai)) : null;
      if (!late) return [];
      blind++;
      return [{ ai: late, teacher: r }];
    });
    const bot = await this.essayPairs();
    pairs.push(...bot.pairs);
    blind += bot.blind;
    const transcripts = { count: 0, words: 0, errors: 0 };
    for (const e of rows) {
      if (!e.text || !e.transcript) continue;
      const w = wordChanges(e.text, e.transcript);
      transcripts.count++;
      transcripts.words += w.words;
      transcripts.errors += w.errors;
    }
    return { ...essayAgreement(pairs), min: GOLD_MIN, transcripts, blind };
  }

  /**
   * Essay jadvalidagi esselar (bot va ustoz kiritgan): AI bahosi ham, ustoz bahosi ham bor.
   * Ustoz kiritgan esseni ustoz AI'dan oldin baholagan bo'lsa — «ko'r» juftlik (AI bahosini ko'rmagan)
   */
  private async essayPairs(): Promise<{ pairs: { ai: RubricSnapshot; teacher: RubricSnapshot }[]; blind: number }> {
    const essays = await this.prisma.essay.findMany({
      where: { AND: [{ reviews: { some: { source: "AI" } } }, { reviews: { some: { source: "TEACHER" } } }] },
      select: { enteredById: true, reviews: { select: { source: true, special: true, criteria: true, totalScore: true, createdAt: true } } },
    });
    const snap = (r: { special: string | null; criteria: unknown; totalScore: number }): RubricSnapshot => ({
      special: r.special,
      scores: Object.fromEntries(((r.criteria ?? []) as { key: string; score: number }[]).map((c) => [c.key, c.score])),
      total: r.totalScore,
    });
    let blind = 0;
    const pairs = essays.flatMap((e) => {
      const ai = e.reviews.find((r) => r.source === "AI");
      const teacher = e.reviews.find((r) => r.source === "TEACHER");
      if (!ai || !teacher) return [];
      // Qayta baholansa ustoz bahosi qayta yoziladi: AI'dan keyin baholangan bo'lsa endi «ko'r» emas
      if (e.enteredById && teacher.createdAt < ai.createdAt) blind++;
      return [{ ai: snap(ai), teacher: snap(teacher) }];
    });
    return { pairs, blind };
  }
}
