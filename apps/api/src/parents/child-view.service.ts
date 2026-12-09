import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import {
  ESSAY_MAX_SCORE,
  ESSAY_RUBRIC,
  childHighlights,
  periodLabel,
  tashkentToday,
  type ChildDetail,
  type ChildEssay,
  type ChildPayments,
} from "@onatili/shared";
import { fullName } from "../advisor/facts";
import { defaultMonthlyFee, effectiveFee } from "../billing/fee";
import { coverage, effective, ymdOf } from "../billing/offline-period";
import { visibleToStudent } from "../essays/visibility";
import { ExternalService } from "../external/external.service";
import type { StoredReview } from "../external/offline-essay-runner";
import { PrismaService } from "../prisma/prisma.service";

const DAY = 86_400_000;
/** Offline test essesi 24 ballik mezon bo'yicha */
const TEST_ESSAY_MAX = 24;
/** Shuncha va undan ko'p o'quvchiga bir kunda faqat «1» qo'yilgan bo'lsa — bu baho emas, belgi */
const MARK_ONLY_MIN = 5;

interface Criterion {
  label?: string;
  score?: number;
  max?: number;
  comment?: string | null;
}

/**
 * Ota-ona paneli: bitta farzand haqida hamma narsa — davomat, offline testlar, ustoz baholagan esselar, to'lov holati.
 * Faqat tasdiqlangan ota-onaga. O'quvchi ko'rmaydigan narsa (e'lon qilinmagan test, ustoz baholamagan esse) bu yerda ham yo'q
 */
@Injectable()
export class ChildViewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly external: ExternalService,
  ) {}

  async detail(parentId: string, studentId: string): Promise<ChildDetail> {
    const link = await this.prisma.parentLink.findUnique({ where: { parentId_studentId: { parentId, studentId } }, select: { status: true } });
    if (!link || link.status === "REJECTED") throw new NotFoundException("Farzand topilmadi");
    if (link.status !== "APPROVED") throw new ForbiddenException("Ustoz tasdiqlashi kutilmoqda");
    const sp = await this.prisma.studentProfile.findUnique({
      where: { id: studentId },
      select: {
        userId: true,
        startedOn: true,
        user: { select: { firstName: true, lastName: true } },
        group: { select: { name: true, schedule: true, monthlyFeeUzs: true } },
      },
    });
    if (!sp) throw new NotFoundException("Farzand topilmadi");
    const [attendance, tests, essays, payments] = await Promise.all([
      this.attendance(studentId),
      this.external.forStudent(studentId, 20, { publishedOnly: true }),
      this.essays(studentId, sp.userId),
      this.payments(studentId, sp.userId, sp.group, sp.startedOn),
    ]);
    const base = { attendance, tests, essays, payments };
    return {
      id: studentId,
      name: fullName(sp.user),
      groupName: sp.group?.name ?? null,
      schedule: sp.group?.schedule ?? null,
      ...base,
      highlights: childHighlights(base, tashkentToday()),
    };
  }

  private async attendance(studentId: string): Promise<ChildDetail["attendance"]> {
    const rows = await this.prisma.attendance.findMany({
      where: { studentId },
      orderBy: { date: "desc" },
      take: 60,
      select: { groupId: true, date: true, status: true, grade: true, note: true },
    });
    const marks = await this.markOnlyDays(rows);
    const records = rows.map((a) => ({
      date: ymdOf(a.date),
      status: a.status,
      grade: marks.has(`${a.groupId}|${ymdOf(a.date)}`) ? null : a.grade,
      note: a.note,
    }));
    const since = ymdOf(new Date(Date.now() - 30 * DAY));
    // Sababli kelmagan kun hisobga kirmaydi
    const month = records.filter((r) => r.date >= since && r.status !== "EXCUSED");
    const grades = month.flatMap((r) => (r.grade ? [r.grade] : []));
    return {
      month: {
        came: month.filter((r) => r.status === "PRESENT" || r.status === "LATE").length,
        total: month.length,
        late: month.filter((r) => r.status === "LATE").length,
        absent: month.filter((r) => r.status === "ABSENT").length,
        avgGrade: grades.length ? Math.round((grades.reduce((s, g) => s + g, 0) / grades.length) * 10) / 10 : null,
      },
      records,
    };
  }

  /**
   * Butun guruhga bir xil «1» qo'yilgan kunlar: bu dars bahosi emas, belgi (prod'da ko'p uchraydi: 49 kishiga 1).
   * Ota-onaga «1/5» bo'lib ko'rinib, o'rtacha bahoni noto'g'ri tushirmasligi uchun bunday kunlarning bahosi ko'rsatilmaydi
   */
  private async markOnlyDays(rows: { groupId: string; date: Date }[]) {
    if (!rows.length) return new Set<string>();
    const days = await this.prisma.attendance.groupBy({
      by: ["groupId", "date"],
      where: { OR: rows.map((r) => ({ groupId: r.groupId, date: r.date })), grade: { not: null } },
      _min: { grade: true },
      _max: { grade: true },
      _count: { grade: true },
    });
    return new Set(days.filter((d) => d._count.grade >= MARK_ONLY_MIN && d._min.grade === 1 && d._max.grade === 1).map((d) => `${d.groupId}|${ymdOf(d.date)}`));
  }

  /** Ustoz baholagan esselar: bot/guruh essesi (ustoz bahosi) va offline test ichidagi yozma ish */
  private async essays(studentId: string, userId: string): Promise<ChildEssay[]> {
    const [own, tests] = await Promise.all([
      this.prisma.essay.findMany({
        where: { userId, ...visibleToStudent, reviews: { some: { source: "TEACHER" } } },
        orderBy: { createdAt: "desc" },
        take: 20,
        select: {
          id: true,
          prompt: true,
          createdAt: true,
          reviews: { where: { source: "TEACHER" }, orderBy: { createdAt: "desc" }, take: 1, select: { totalScore: true, feedback: true, criteria: true } },
        },
      }),
      this.prisma.externalResult.findMany({
        where: { studentId, essayScore: { not: null }, test: { publishedAt: { not: null } } },
        orderBy: { test: { takenAt: "desc" } },
        take: 20,
        select: { id: true, essayScore: true, submittedAt: true, test: { select: { title: true, takenAt: true } }, essay: { select: { review: true } } },
      }),
    ]);
    const fromOwn = own.flatMap((e): ChildEssay[] => {
      const r = e.reviews[0];
      if (!r) return [];
      const crit = Array.isArray(r.criteria) ? (r.criteria as Criterion[]) : [];
      return [
        {
          id: e.id,
          kind: "essay",
          title: e.prompt,
          score: r.totalScore,
          max: ESSAY_MAX_SCORE,
          date: e.createdAt.toISOString(),
          comment: r.feedback,
          bands: crit.map((c) => ({ label: c.label ?? "", score: c.score ?? 0, max: c.max ?? 0, comment: c.comment ?? null })),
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

  private async payments(studentId: string, userId: string, group: { monthlyFeeUzs: number | null } | null, startedOn: Date | null): Promise<ChildPayments> {
    const sub = await this.prisma.subscription.findFirst({
      where: { userId, status: "ACTIVE", endsAt: { gt: new Date() } },
      orderBy: { endsAt: "desc" },
      select: { endsAt: true, plan: { select: { name: true } } },
    });
    const subscription = sub ? { planName: sub.plan.name, endsAt: sub.endsAt.toISOString() } : null;
    if (!group) return { offline: null, subscription };
    const pays = await this.prisma.offlinePayment.findMany({ where: { studentId }, orderBy: { month: "desc" }, take: 12 });
    const cov = coverage(pays, tashkentToday(), startedOn ? ymdOf(startedOn) : null);
    return {
      offline: {
        feeUzs: effectiveFee(group.monthlyFeeUzs, await defaultMonthlyFee(this.prisma)),
        coveredUntil: cov.coveredUntil,
        overdueDays: cov.overdueDays,
        history: pays
          .map((p) => ({ p, e: effective(p) }))
          .sort((a, b) => b.e.end.localeCompare(a.e.end))
          .map(({ p, e }) => ({ period: periodLabel(e.start, e.end), amountUzs: p.amountUzs, paidOn: e.paidOn })),
      },
      subscription,
    };
  }
}
