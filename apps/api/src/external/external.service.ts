import { BadRequestException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@onatili/db";
import {
  type ExternalRasch,
  type ExternalRankingRow,
  type ExternalSection,
  type ExternalSectionScore,
  type ExternalTestDetail,
  type ExternalTestSummary,
} from "@onatili/shared";
import { ENV, type Env } from "../config/env";
import { NotifyService } from "../notify/notify.service";
import { esc } from "../notify/telegram";
import { PrismaService } from "../prisma/prisma.service";
import { TrashService } from "../trash/trash.service";
import { VoiceService } from "../voice/voice.service";

const fullName = (u: { firstName: string; lastName: string | null }) => [u.firstName, u.lastName].filter(Boolean).join(" ");
const round1 = (x: number) => Math.round(x * 10) / 10;
const avg = (xs: number[]) => (xs.length ? round1(xs.reduce((s, x) => s + x, 0) / xs.length) : null);

/**
 * Offline test natijalari: ko'rish, bog'lash, e'lon qilish (import: ExternalImportService).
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

  // ---------------- Admin ko'rinishi ----------------

  async list(): Promise<ExternalTestSummary[]> {
    const tests = await this.prisma.externalTest.findMany({
      orderBy: [{ takenAt: "desc" }, { createdAt: "desc" }],
      include: { results: { select: { percent: true, studentId: true, outsider: true } } },
    });
    return tests.map((t) => this.summary(t));
  }

  private summary(
    t: Prisma.ExternalTestGetPayload<object> & { results: { percent: number; studentId: string | null; outsider: boolean }[] },
  ): ExternalTestSummary {
    return {
      id: t.id,
      source: t.source,
      code: t.code,
      title: t.title,
      subject: t.subject,
      questionCount: t.questionCount,
      participants: t.results.length,
      matched: t.results.filter((r) => r.studentId).length,
      outsiders: t.results.filter((r) => r.outsider).length,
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
      audience: await this.audience(id),
      sections: secMeta,
      rasch: (t.rasch as unknown as ExternalRasch | null) ?? null,
      answerKey: t.answerKey,
      keyEdits: (t.keyEdits ?? {}) as Record<string, string>,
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
          outsider: r.outsider,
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

  /** E'lon qilinganda kimga xabar boradi: hali xabar olmagan o'quvchilar (bloklanmaganlar) va ularning tasdiqlangan ota-onalari */
  private async audience(testId: string) {
    const rows = await this.prisma.externalResult.findMany({
      where: { testId, studentId: { not: null }, notifiedAt: null, student: { user: { isBlocked: false } } },
      select: { student: { select: { user: { select: { telegramId: true } }, parents: { where: { status: "APPROVED" }, select: { id: true } } } } },
    });
    return {
      students: rows.filter((r) => r.student?.user.telegramId != null).length,
      parents: rows.reduce((n, r) => n + (r.student?.parents.length ?? 0), 0),
    };
  }

  /**
   * Natijani bog'lash. studentId — o'quvchiga bog'lash; null — bog'lanishni uzish (yana «topilmagan» bo'ladi);
   * outsider — «ro'yxatda yo'q (begona)»: bazaga qo'shilmaydi, bog'lanmagan sanalmaydi, xabar bormaydi.
   */
  async link(actorId: string, testId: string, resultId: string, studentId: string | null, outsider = false) {
    const r = await this.prisma.externalResult.findFirst({ where: { id: resultId, testId } });
    if (!r) throw new NotFoundException("Natija topilmadi");
    if (outsider && studentId) throw new BadRequestException("Begona odam oʻquvchiga bogʻlanmaydi");
    if (studentId && !(await this.prisma.studentProfile.findUnique({ where: { id: studentId }, select: { id: true } })))
      throw new NotFoundException("Oʻquvchi topilmadi");
    await this.prisma.externalResult.update({ where: { id: resultId }, data: { studentId, outsider, manualMatch: true } });
    await this.prisma.auditLog.create({
      data: { actorId, action: "external.link", entity: "ExternalResult", entityId: resultId, meta: { studentId, outsider } },
    });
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
          `📊 <b>${title}</b> testi natijangiz tayyor.\nNatijani, xatolaringizni va guruhdagi oʻrningizni ilovada koʻring.`,
          `/external/${r.id}`,
          "Natijani koʻrish",
        );
        students++;
      }
      for (const p of s.parents) {
        await this.notify.sendApp(
          p.parent.telegramId,
          `📊 <b>${esc(fullName(s.user))}</b> «${title}» testini topshirdi, natijasi tayyor.\nNatijani ilovada koʻring.`,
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
}
