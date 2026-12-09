import { BadRequestException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@onatili/db";
import {
  ESSAY_RUBRIC,
  ESSAY_SPECIAL,
  NAME_MATCH_THRESHOLD,
  nameMatchScore,
  gradeMilliy,
  isOmrExport,
  milliyTotal,
  questionPoints,
  sectionQuestions,
  parseOmrExport,
  parseTestMatrix,
  type ExternalPreview,
  type ExternalRasch,
  type ExternalRankingRow,
  type ExternalRowInput,
  type ExternalSection,
  type ExternalSectionScore,
  type ExternalTestDetail,
  type ExternalTestInput,
  type ExternalTestSummary,
  type MyExternalResult,
  type MyExternalResultDetail,
} from "@onatili/shared";
import { ENV, type Env } from "../config/env";
import { NotifyService } from "../notify/notify.service";
import { esc } from "../notify/telegram";
import type { JwtUser } from "../auth/decorators";
import { visibleStudent } from "../parents/child-access";
import { PrismaService } from "../prisma/prisma.service";
import { TrashService } from "../trash/trash.service";
import { VoiceService, toVoiceView } from "../voice/voice.service";
import type { StoredReview } from "./offline-essay-runner";

const rasch = (i: ExternalTestInput) => (i.rasch ?? Prisma.DbNull) as Prisma.InputJsonValue | typeof Prisma.DbNull;
const fullName = (u: { firstName: string; lastName: string | null }) => [u.firstName, u.lastName].filter(Boolean).join(" ");
const round1 = (x: number) => Math.round(x * 10) / 10;
const avg = (xs: number[]) => (xs.length ? round1(xs.reduce((s, x) => s + x, 0) / xs.length) : null);

type Match = { studentId: string; name: string; how: "username" | "name" };

/**
 * Offline test natijalari: CSV matritsa fayli orqali import qilinadi.
 * O'quvchi username, keyin ism bo'yicha topiladi.
 */
@Injectable()
export class ExternalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notify: NotifyService,
    private readonly trash: TrashService,
    private readonly voices: VoiceService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  // ---------------- CSV import ----------------

  fromCsv(d: { fileName: string; title: string | null; content: string }): ExternalTestInput {
    if (isOmrExport(d.content)) return this.fromOmr(d);
    let parsed;
    try {
      parsed = parseTestMatrix(d.content);
    } catch (e) {
      throw new BadRequestException(e instanceof Error ? e.message : "Faylni o'qib bo'lmadi");
    }
    // "test-K7P2QX-matritsa.csv" -> K7P2QX; bo'lmasa fayl nomi
    const code = /test-([A-Z0-9]{4,12})/i.exec(d.fileName)?.[1]?.toUpperCase() ?? d.fileName.replace(/\.[^.]+$/, "").slice(0, 60);
    return {
      source: "CSV",
      code,
      title: d.title?.trim() || `Test ${code}`,
      subject: null,
      questionCount: parsed.questionCount,
      sections: [],
      rasch: null,
      rows: parsed.rows,
    };
  }

  /** Skaner eksporti (Mock22_2026-09-01.csv): bo'limlar va Milliy sertifikat bahosi bilan */
  private fromOmr(d: { fileName: string; title: string | null; content: string }): ExternalTestInput {
    const date = /(\d{4}-\d{2}-\d{2})/.exec(d.fileName)?.[1] ?? null;
    let p;
    try {
      p = parseOmrExport(d.content, date);
    } catch (e) {
      throw new BadRequestException(e instanceof Error ? e.message : "Faylni o'qib bo'lmadi");
    }
    const rasch = p.milliy ? gradeMilliy(p.rows) : null;
    const code = d.fileName.replace(/\.[^.]+$/, "").slice(0, 60);
    const when = date ? ` · ${date.split("-").reverse().join(".")}` : "";
    const title = d.title?.trim() || `${p.exam ?? code}${when}`;
    return { source: "CSV", code, title, subject: null, questionCount: p.questionCount, sections: p.sections, rasch, rows: p.rows };
  }

  // ---------------- O'quvchini topish ----------------

  private async matcher() {
    const students = await this.prisma.studentProfile.findMany({
      where: { user: { role: "STUDENT" } },
      select: { id: true, user: { select: { firstName: true, lastName: true, username: true } } },
    });
    const byUser = new Map(students.filter((s) => s.user.username).map((s) => [s.user.username!.toLowerCase(), s]));
    return (r: Pick<ExternalRowInput, "username" | "name">): Match | null => {
      const u = r.username ? byUser.get(r.username.toLowerCase()) : undefined;
      if (u) return { studentId: u.id, name: fullName(u.user), how: "username" };
      let best: { s: (typeof students)[number]; score: number } | null = null;
      for (const s of students) {
        const score = nameMatchScore(r.name, fullName(s.user));
        if (score >= NAME_MATCH_THRESHOLD && (!best || score > best.score)) best = { s, score };
      }
      return best ? { studentId: best.s.id, name: fullName(best.s.user), how: "name" } : null;
    };
  }

  async preview(input: ExternalTestInput): Promise<ExternalPreview> {
    const match = await this.matcher();
    const existing = await this.prisma.externalTest.findUnique({ where: { source_code: { source: input.source, code: input.code } }, select: { id: true } });
    const { rows, ...test } = input;
    return {
      test: { ...test, participants: rows.length, alreadyImported: Boolean(existing) },
      rows: rows.map((r) => ({
        key: r.key,
        name: r.name,
        username: r.username,
        percent: r.percent,
        scaledScore: r.scaledScore,
        grade: r.grade,
        match: match(r),
      })),
    };
  }

  /** Qayta import: natijalar yangilanadi, qo'lda bog'langan o'quvchi saqlanadi */
  async save(actorId: string, input: ExternalTestInput): Promise<{ id: string; created: number; updated: number; matched: number }> {
    if (!input.rows.length) throw new BadRequestException("Testda hali natija yo'q");
    const match = await this.matcher();
    const takenAt = input.rows
      .map((r) => r.submittedAt)
      .filter((x): x is string => !!x)
      .sort()[0];
    const test = await this.prisma.externalTest.upsert({
      where: { source_code: { source: input.source, code: input.code } },
      update: {
        title: input.title,
        subject: input.subject,
        questionCount: input.questionCount,
        sections: input.sections as unknown as Prisma.InputJsonValue,
        rasch: rasch(input),
      },
      create: {
        source: input.source,
        code: input.code,
        title: input.title,
        subject: input.subject,
        questionCount: input.questionCount,
        sections: input.sections as unknown as Prisma.InputJsonValue,
        rasch: rasch(input),
        takenAt: takenAt ? new Date(takenAt) : new Date(),
        importedById: actorId,
      },
    });
    const old = new Map(
      (
        await this.prisma.externalResult.findMany({ where: { testId: test.id }, select: { key: true, manualMatch: true, studentId: true, essayScore: true } })
      ).map((r) => [r.key, r]),
    );
    let created = 0;
    let matched = 0;
    await this.prisma.$transaction(
      input.rows.map((r) => {
        const prev = old.get(r.key);
        const studentId = prev?.manualMatch ? prev.studentId : (match(r)?.studentId ?? null);
        if (studentId) matched++;
        if (!prev) created++;
        // Ustoz kiritgan esse qayta importda saqlanadi, umumiy ball shu bilan qayta hisoblanadi
        const essayScore = r.testScore != null ? (prev?.essayScore ?? null) : null;
        const total = r.testScore != null ? milliyTotal(r.testScore, essayScore) : { scaledScore: r.scaledScore, grade: r.grade };
        const data = {
          name: r.name,
          username: r.username,
          studentId,
          correct: r.correct,
          wrong: r.wrong,
          blank: r.blank,
          score: r.score,
          maxScore: r.maxScore,
          percent: r.percent,
          scaledScore: total.scaledScore,
          grade: total.grade,
          testScore: r.testScore,
          essayScore,
          sections: r.sections as unknown as Prisma.InputJsonValue,
          answers: r.answers,
          submittedAt: r.submittedAt ? new Date(r.submittedAt) : null,
          durationSec: r.durationSec,
        };
        return this.prisma.externalResult.upsert({
          where: { testId_key: { testId: test.id, key: r.key } },
          update: data,
          create: { ...data, testId: test.id, key: r.key },
        });
      }),
    );
    await this.prisma.auditLog.create({
      data: {
        actorId,
        action: "external.import",
        entity: "ExternalTest",
        entityId: test.id,
        meta: { source: input.source, code: input.code, rows: input.rows.length, matched },
      },
    });
    return { id: test.id, created, updated: input.rows.length - created, matched };
  }

  // ---------------- Admin ko'rinishi ----------------

  async list(): Promise<ExternalTestSummary[]> {
    const tests = await this.prisma.externalTest.findMany({
      orderBy: [{ takenAt: "desc" }, { createdAt: "desc" }],
      include: { results: { select: { percent: true, studentId: true } } },
    });
    return tests.map((t) => this.summary(t));
  }

  private summary(t: Prisma.ExternalTestGetPayload<object> & { results: { percent: number; studentId: string | null }[] }): ExternalTestSummary {
    return {
      id: t.id,
      source: t.source,
      code: t.code,
      title: t.title,
      subject: t.subject,
      questionCount: t.questionCount,
      participants: t.results.length,
      matched: t.results.filter((r) => r.studentId).length,
      avgPercent: avg(t.results.map((r) => r.percent)),
      takenAt: t.takenAt?.toISOString() ?? null,
      importedAt: t.createdAt.toISOString(),
      notifiedAt: t.notifiedAt?.toISOString() ?? null,
      publishedAt: t.publishedAt?.toISOString() ?? null,
    };
  }

  async detail(id: string): Promise<ExternalTestDetail> {
    const t = await this.prisma.externalTest.findUnique({
      where: { id },
      include: {
        results: {
          orderBy: [{ percent: "desc" }, { durationSec: "asc" }],
          include: { student: { select: { id: true, user: { select: { firstName: true, lastName: true } } } } },
        },
      },
    });
    if (!t) throw new NotFoundException("Test topilmadi");
    const rs = t.results;
    const sorted = rs.map((r) => r.percent).sort((a, b) => a - b);
    const median = sorted.length
      ? round1(sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2)
      : null;
    const buckets = Array.from({ length: 10 }, (_, i) => ({ label: i === 9 ? "90–100" : `${i * 10}–${i * 10 + 9}`, count: 0 }));
    for (const r of rs) buckets[Math.min(9, Math.floor(r.percent / 10))].count++;
    const questions = Array.from({ length: t.questionCount }, (_, i) => {
      const states = rs.map((r) => r.answers[i]).filter((x) => x && x !== "-");
      const n = states.length || 1;
      return {
        q: i + 1,
        correctPct: round1((states.filter((x) => x === "c").length / n) * 100),
        blankPct: round1((states.filter((x) => x === "b").length / n) * 100),
      };
    });
    const secMeta = (t.sections as unknown as ExternalSection[]) ?? [];
    const sections = secMeta.map((s, i) => ({
      ...s,
      avgPercent: avg(rs.map((r) => (r.sections as unknown as ExternalSectionScore[])[i]?.percent).filter((x): x is number => typeof x === "number")) ?? 0,
    }));
    let rank = 0;
    let prev = -1;
    return {
      ...this.summary(t),
      sections: secMeta,
      rasch: (t.rasch as unknown as ExternalRasch | null) ?? null,
      stats: { median, buckets, questions, sections },
      rows: rs.map((r, i) => {
        if (r.percent !== prev) {
          rank = i + 1;
          prev = r.percent;
        }
        return {
          id: r.id,
          rank,
          name: r.name,
          username: r.username,
          student: r.student ? { id: r.student.id, name: fullName(r.student.user) } : null,
          manualMatch: r.manualMatch,
          correct: r.correct,
          wrong: r.wrong,
          blank: r.blank,
          score: r.score,
          maxScore: r.maxScore,
          percent: r.percent,
          scaledScore: r.scaledScore,
          grade: r.grade,
          testScore: r.testScore,
          essayScore: r.essayScore,
          sectionScores: (r.sections as unknown as ExternalSectionScore[]) ?? [],
          answers: r.answers,
          submittedAt: r.submittedAt?.toISOString() ?? null,
          notifiedAt: r.notifiedAt?.toISOString() ?? null,
        };
      }),
    };
  }

  async link(actorId: string, testId: string, resultId: string, studentId: string | null) {
    const r = await this.prisma.externalResult.findFirst({ where: { id: resultId, testId } });
    if (!r) throw new NotFoundException("Natija topilmadi");
    if (studentId && !(await this.prisma.studentProfile.findUnique({ where: { id: studentId }, select: { id: true } })))
      throw new NotFoundException("O'quvchi topilmadi");
    await this.prisma.externalResult.update({ where: { id: resultId }, data: { studentId, manualMatch: true } });
    await this.prisma.auditLog.create({ data: { actorId, action: "external.link", entity: "ExternalResult", entityId: resultId, meta: { studentId } } });
    return { ok: true };
  }

  /** Korzinkaga: natijalar, esse baholari va varoq rasmlari 30 kun saqlanadi, ega tiklay oladi */
  async remove(actorId: string, id: string) {
    const t = await this.prisma.externalTest.findUnique({ where: { id }, select: { title: true, code: true } });
    if (!t) throw new NotFoundException("Test topilmadi");
    await this.trash.remove({ kind: "EXTERNAL_TEST", id, title: t.title, actorId });
    await this.prisma.auditLog.create({ data: { actorId, action: "external.delete", entity: "ExternalTest", entityId: id, meta: t } });
    return { ok: true };
  }

  /**
   * "Natija tayyor" xabari: o'quvchi va tasdiqlangan ota-onalarga. Natija matnda YO'Q (ataylab):
   * ko'rish uchun ilovani ochishga undaydi. Avval xabar olganlarga qayta yuborilmaydi.
   */
  async sendNotices(actorId: string, id: string) {
    const t = await this.prisma.externalTest.findUnique({ where: { id }, select: { title: true, publishedAt: true } });
    if (!t) throw new NotFoundException("Test topilmadi");
    // Natija xabardan OLDIN ochiladi: o'quvchi havolani bosganda natija tayyor turishi kerak
    if (!t.publishedAt) await this.prisma.externalTest.update({ where: { id }, data: { publishedAt: new Date() } });
    const rows = await this.prisma.externalResult.findMany({
      where: { testId: id, studentId: { not: null }, notifiedAt: null },
      select: {
        id: true,
        student: {
          select: {
            user: { select: { firstName: true, lastName: true, telegramId: true, isBlocked: true } },
            parents: { where: { status: "APPROVED" }, select: { parent: { select: { telegramId: true } } } },
          },
        },
      },
    });
    let students = 0;
    let parents = 0;
    const title = esc(t.title);
    for (const r of rows) {
      const s = r.student!;
      if (s.user.isBlocked) continue;
      if (s.user.telegramId !== null) {
        await this.notify.sendApp(
          s.user.telegramId,
          `📊 <b>${title}</b> testi natijangiz tayyor.\nNatijani, xatolaringizni va guruhdagi o'rningizni ilovada ko'ring.`,
          `/external/${r.id}`,
          "Natijani ko'rish",
        );
        students++;
      }
      for (const p of s.parents) {
        await this.notify.sendApp(
          p.parent.telegramId,
          `📊 <b>${esc(fullName(s.user))}</b> «${title}» testini topshirdi, natijasi tayyor.\nNatijani ilovada ko'ring.`,
          "/",
          "Ilovani ochish",
        );
        parents++;
      }
    }
    const now = new Date();
    await this.prisma.externalResult.updateMany({ where: { id: { in: rows.map((r) => r.id) } }, data: { notifiedAt: now } });
    await this.prisma.externalTest.update({ where: { id }, data: { notifiedAt: now } });
    // Ustozning ovozli izohlari natija xabaridan keyin boradi
    await this.voices.sendPublished(id);
    await this.prisma.auditLog.create({ data: { actorId, action: "external.notify", entity: "ExternalTest", entityId: id, meta: { students, parents } } });
    return { students, parents };
  }

  async ranking(days: number): Promise<ExternalRankingRow[]> {
    const since = days ? new Date(Date.now() - days * 86_400_000) : undefined;
    const rs = await this.prisma.externalResult.findMany({
      where: { studentId: { not: null }, ...(since ? { test: { takenAt: { gte: since } } } : {}) },
      orderBy: { test: { takenAt: "asc" } },
      select: { percent: true, student: { select: { id: true, group: { select: { name: true } }, user: { select: { firstName: true, lastName: true } } } } },
    });
    const by = new Map<string, { name: string; groupName: string | null; ps: number[] }>();
    for (const r of rs) {
      const s = r.student!;
      const e = by.get(s.id) ?? { name: fullName(s.user), groupName: s.group?.name ?? null, ps: [] };
      e.ps.push(r.percent);
      by.set(s.id, e);
    }
    return [...by]
      .map(([studentId, e]) => ({
        studentId,
        name: e.name,
        groupName: e.groupName,
        tests: e.ps.length,
        avgPercent: avg(e.ps)!,
        best: Math.max(...e.ps),
        last: e.ps.at(-1)!,
      }))
      .sort((a, b) => b.avgPercent - a.avgPercent || b.tests - a.tests);
  }

  // ---------------- O'quvchi va ota-ona ilovasi ----------------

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
      include: { test: { select: { title: true, subject: true, takenAt: true, questionCount: true } } },
    });
    const rank = await this.ranks([...new Set(rs.map((r) => r.testId))]);
    return rs.map((r) => {
      const k = rank(r.testId, r.percent);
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
        scaledScore: r.scaledScore,
        grade: r.grade,
        rank: k.rank,
        participants: k.participants,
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
        test: { select: { title: true, subject: true, takenAt: true, questionCount: true, rasch: true, sections: true } },
        essay: { select: { review: true, imageUrls: true, transcript: true } },
        voice: true,
      },
    });
    if (!r) throw new NotFoundException("Natija topilmadi");
    const k = (await this.ranks([r.testId]))(r.testId, r.percent);
    const review = this.shownReview(r.essayScore, r.essay?.review);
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
      scaledScore: r.scaledScore,
      grade: r.grade,
      rank: k.rank,
      participants: k.participants,
      testScore: r.testScore,
      essayScore: r.essayScore,
      essayComment: review?.comment ?? null,
      essayBands:
        review && !review.special
          ? ESSAY_RUBRIC.map((c) => ({ label: c.label, score: review.scores[c.key] ?? 0, max: c.max, comment: review.comments?.[c.key] ?? null }))
          : [],
      essaySpecial: review?.special ? ESSAY_SPECIAL[review.special].label : null,
      essayPages: r.essay?.imageUrls.length ?? 0,
      essayText: review ? (r.essay?.transcript ?? null) : null,
      essayVoice: r.essayScore != null ? toVoiceView(r.voice) : null,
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
