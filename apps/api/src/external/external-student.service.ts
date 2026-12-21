import { Injectable, NotFoundException } from "@nestjs/common";
import {
  ESSAY_RUBRIC,
  ESSAY_SPECIAL,
  questionPoints,
  sectionQuestions,
  type ExternalRasch,
  type ExternalSection,
  type ExternalSectionScore,
  type MyExternalResult,
  type MyExternalResultDetail,
} from "@onatili/shared";
import type { JwtUser } from "../auth/decorators";
import { visibleStudent } from "../parents/child-access";
import { PrismaService } from "../prisma/prisma.service";
import { toVoiceView } from "../voice/voice.service";
import type { StoredReview } from "./offline-essay-runner";

const round1 = (x: number) => Math.round(x * 10) / 10;
const avg = (xs: number[]) => (xs.length ? round1(xs.reduce((s, x) => s + x, 0) / xs.length) : null);

/** O'quvchi ko'radigan qism: yozma ish bali ustoz umumiy natijani yuborgachgina ko'rinadi, ungacha faqat test bali (darajasiz) */
function shownScores(r: { testScore: number | null; essayScore: number | null; scaledScore: number | null; grade: string | null }, essayOpen: boolean) {
  const essayScore = essayOpen ? r.essayScore : null;
  const testOnly = r.testScore != null && essayScore == null;
  return testOnly ? { essayScore, testOnly, scaledScore: r.testScore, grade: null } : { essayScore, testOnly, scaledScore: r.scaledScore, grade: r.grade };
}

/** O'quvchi va ota-ona ilovasi: offline test natijalarini ko'rish (admin ko'rinishi: ExternalService) */
@Injectable()
export class ExternalStudentService {
  constructor(private readonly prisma: PrismaService) {}

  /** Testdagi o'rni: ochiq natijali testlarning hamma qatnashchilari ichida */
  private async ranks(testIds: string[]) {
    const all = await this.prisma.externalResult.findMany({ where: { testId: { in: testIds } }, select: { testId: true, percent: true } });
    const by = new Map<string, number[]>();
    for (const r of all) by.set(r.testId, [...(by.get(r.testId) ?? []), r.percent]);
    return (testId: string, percent: number) => {
      const ps = by.get(testId) ?? [];
      return { rank: ps.filter((p) => p > percent).length + 1, participants: ps.length, avg: avg(ps) ?? 0 };
    };
  }

  /** publishedOnly: o'quvchi va ota-ona uchun — xodim «Xabar yuborish»ni bosmaguncha natija ko'rinmaydi */
  async forStudent(studentId: string, take = 30, opts: { publishedOnly?: boolean } = {}): Promise<MyExternalResult[]> {
    const rs = await this.prisma.externalResult.findMany({
      where: { studentId, ...(opts.publishedOnly ? { test: { publishedAt: { not: null } } } : {}) },
      orderBy: { test: { takenAt: "desc" } },
      take,
      include: { test: { select: { title: true, subject: true, takenAt: true, questionCount: true, essayPublishedAt: true } } },
    });
    const rank = await this.ranks([...new Set(rs.map((r) => r.testId))]);
    return rs.map((r) => {
      const k = rank(r.testId, r.percent);
      // Xodim (publishedOnly emas) kiritilgan ballni darhol ko'radi
      const shown = shownScores(r, !opts.publishedOnly || !!r.test.essayPublishedAt);
      return {
        id: r.id,
        title: r.test.title,
        subject: r.test.subject,
        takenAt: (r.submittedAt ?? r.test.takenAt)?.toISOString() ?? null,
        correct: r.correct,
        questionCount: r.test.questionCount,
        score: r.score,
        maxScore: r.maxScore,
        percent: r.percent,
        scaledScore: shown.scaledScore,
        grade: opts.publishedOnly ? shown.grade : r.grade,
        rank: k.rank,
        participants: k.participants,
        testOnly: shown.testOnly,
      };
    });
  }

  /**
   * O'quvchiga ko'rinadigan ustoz tahlili: faqat natijadagi esse bali aynan shu tahlildan bo'lsa.
   * Baho olib tashlangan yoki keyin qo'lda boshqa ball yozilgan bo'lsa eski tahlil ko'rsatilmaydi.
   */
  private shownReview(essayScore: number | null, raw: unknown) {
    const r = raw as StoredReview | null | undefined;
    return r && essayScore != null && r.total === essayScore ? r : null;
  }

  async myDetail(user: JwtUser, resultId: string): Promise<MyExternalResultDetail> {
    const r = await this.prisma.externalResult.findFirst({
      where: { id: resultId, student: visibleStudent(user), test: { publishedAt: { not: null } } },
      include: {
        test: { select: { title: true, subject: true, takenAt: true, questionCount: true, essayPublishedAt: true, rasch: true, sections: true } },
        essay: { select: { review: true, imageUrls: true, transcript: true } },
        voice: true,
      },
    });
    if (!r) throw new NotFoundException("Natija topilmadi");
    const k = (await this.ranks([r.testId]))(r.testId, r.percent);
    const shown = shownScores(r, !!r.test.essayPublishedAt);
    const review = this.shownReview(shown.essayScore, r.essay?.review);
    return {
      id: r.id,
      title: r.test.title,
      subject: r.test.subject,
      takenAt: (r.submittedAt ?? r.test.takenAt)?.toISOString() ?? null,
      correct: r.correct,
      questionCount: r.test.questionCount,
      score: r.score,
      maxScore: r.maxScore,
      percent: r.percent,
      scaledScore: shown.scaledScore,
      grade: shown.grade,
      rank: k.rank,
      participants: k.participants,
      testOnly: shown.testOnly,
      testScore: r.testScore,
      essayScore: shown.essayScore,
      essayComment: review?.comment ?? null,
      essayBands:
        review && !review.special
          ? ESSAY_RUBRIC.map((c) => ({ label: c.label, score: review.scores[c.key] ?? 0, max: c.max, comment: review.comments?.[c.key] ?? null }))
          : [],
      essaySpecial: review?.special ? ESSAY_SPECIAL[review.special].label : null,
      essayPages: r.essay?.imageUrls.length ?? 0,
      essayText: review ? (r.essay?.transcript ?? null) : null,
      essayVoice: shown.essayScore != null ? toVoiceView(r.voice) : null,
      questions: this.questionsOf(r.answers, r.testScore, r.test.rasch as unknown as ExternalRasch | null, r.test.sections as unknown as ExternalSection[]),
      wrong: r.wrong,
      blank: r.blank,
      sections: (r.sections as unknown as ExternalSectionScore[]) ?? [],
      answers: r.answers,
      avgPercent: k.avg,
    };
  }

  private questionsOf(answers: string, testScore: number | null, rasch: ExternalRasch | null, sections: ExternalSection[]) {
    if (testScore == null || !rasch) return null;
    const pts = questionPoints(
      answers,
      rasch.items.map((i) => i.w),
      testScore,
    );
    return pts.map((points, j) => ({ points, section: sections.find((s) => sectionQuestions(s).includes(j + 1))?.title ?? null }));
  }

  async mine(userId: string) {
    const sp = await this.prisma.studentProfile.findUnique({ where: { userId }, select: { id: true } });
    return sp ? this.forStudent(sp.id, 30, { publishedOnly: true }) : [];
  }
}
