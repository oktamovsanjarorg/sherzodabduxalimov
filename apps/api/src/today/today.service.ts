import { Injectable } from "@nestjs/common";
import { ESSAY_MAX_SCORE, paymentNotice, tashkentToday, type MyToday, type TodayMain, type TodayPayment, type TodayResult } from "@onatili/shared";
import { absenceAhead } from "../absence/ahead";
import { reasonOf, reasonSelect } from "../absence/reason";
import { listedLessons, listedTests } from "../content/visible";
import { defaultMonthlyFee } from "../billing/fee";
import { ymdOf } from "../billing/offline-period";
import { payStateOf, payStateSelect, studentFee } from "../billing/offline-state";
import { EssaysService } from "../essays/essays.service";
import { visibleToStudent } from "../essays/visibility";
import { ExternalStudentService } from "../external/external-student.service";
import { markKey, markOnlyDays } from "../parents/mark-only";
import { PrismaService } from "../prisma/prisma.service";

/** Natija shuncha vaqt «yangi» hisoblanadi va "Bugun"ning asosiy ishi bo'lib chiqadi */
const NEW_RESULT_MS = 48 * 3600_000;
const RESULTS = 4;

const profileSelect = {
  id: true,
  ...payStateSelect,
  group: { select: { name: true, schedule: true, isActive: true, monthlyFeeUzs: true } },
  attendance: { orderBy: { date: "desc" as const }, take: 1, select: { groupId: true, date: true, status: true, grade: true, note: true, ...reasonSelect } },
};

/** Natija ochilgan payt: umumiy natija keyin yuborilsa, u yana «yangi» bo'lib chiqadi */
function openedAt(r: { testOnly: boolean; takenAt: string | null }, t?: { publishedAt: Date | null; essayPublishedAt: Date | null }) {
  return (r.testOnly ? null : t?.essayPublishedAt) ?? t?.publishedAt ?? new Date(r.takenAt ?? 0);
}

/** O'quvchi "Bugun" sahifasi: bitta javobda asosiy ish, oxirgi dars, oxirgi natijalar va to'lov muddati. Faqat o'qiydi */
@Injectable()
export class TodayService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly essays: EssaysService,
    private readonly external: ExternalStudentService,
  ) {}

  async today(userId: string): Promise<MyToday> {
    const date = tashkentToday();
    const sp = await this.prisma.studentProfile.findUnique({ where: { userId }, select: profileSelect });
    const [cfg, own, tests, lastLesson, payment, lessons, publishedTests, absence] = await Promise.all([
      this.essays.config(userId),
      this.ownEssays(userId),
      sp ? this.testResults(sp.id) : [],
      this.lastLesson(sp?.attendance[0]),
      sp?.group?.isActive ? this.payment(sp, sp.group.monthlyFeeUzs, date) : null,
      this.prisma.lesson.count({ where: listedLessons }),
      // Yashirin kursdagi yoki savolsiz test sanalmaydi: "Mashq" boʻsh ochilmasin
      this.prisma.test.count({ where: listedTests }),
      sp?.group?.isActive ? absenceAhead(this.prisma, sp, "STUDENT") : null,
    ]);
    const dayStart = new Date(`${date}T00:00:00+05:00`);
    // O'zi bugun yuborganlari (qoralama va ustoz kiritgani emas)
    const sentToday = own.filter((e) => !e.enteredById && e.status !== "DRAFT" && e.createdAt >= dayStart);
    const results = [...tests, ...own.flatMap((e) => this.essayResult(e))].sort((a, b) => b.date.localeCompare(a.date));
    return {
      date,
      group: sp?.group?.isActive ? { name: sp.group.name, schedule: sp.group.schedule } : null,
      main: this.main(own, results, sentToday),
      essay: {
        sentToday: sentToday.length,
        aiLeft: cfg.aiEnabled ? Math.max(0, cfg.aiDailyLimit - cfg.aiUsedToday) : null,
        aiDailyLimit: cfg.aiDailyLimit,
        trialUsed: cfg.aiTrialUsed,
      },
      lastLesson,
      absence,
      results: results.slice(0, RESULTS),
      payment,
      hasLessons: lessons + publishedTests > 0,
    };
  }

  /** Tartib: tekshirilayotgan esse, yangi natija (ustoz bahosi yoki sinov), esse yozish, bugun yuborilgan esse */
  private main(own: OwnEssay[], results: TodayResult[], sentToday: OwnEssay[]): TodayMain {
    const checking = own.find((e) => e.status === "AI_CHECKING" && !e.enteredById);
    if (checking) return { kind: "ESSAY_CHECKING", essayId: checking.id, prompt: checking.prompt };
    const since = new Date(Date.now() - NEW_RESULT_MS).toISOString();
    // AI taxmini «yangi natija» emas: u esse yuborilgan zahoti ko'rinadi
    const fresh = results.find((r) => r.date >= since && (r.kind === "TEST" || r.source === "TEACHER"));
    if (fresh) return { kind: "NEW_RESULT", result: fresh };
    const last = sentToday[0];
    return last ? { kind: "ESSAY_DONE", essayId: last.id, prompt: last.prompt, atTeacher: last.status === "SUBMITTED" } : { kind: "WRITE_ESSAY" };
  }

  private ownEssays(userId: string) {
    return this.prisma.essay.findMany({
      where: { userId, ...visibleToStudent },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        id: true,
        prompt: true,
        status: true,
        createdAt: true,
        enteredById: true,
        batchId: true,
        reviews: { orderBy: { createdAt: "desc" }, select: { source: true, totalScore: true, createdAt: true } },
      },
    });
  }

  /** Ustoz bahosi bo'lsa u, aks holda AI taxmini (ro'yxatdagi qoida bilan bir xil) */
  private essayResult(e: OwnEssay): TodayResult[] {
    const r = e.reviews.find((x) => x.source === "TEACHER") ?? e.reviews.find((x) => x.source === "AI");
    if (!r) return [];
    return [
      {
        kind: "ESSAY",
        id: e.id,
        title: e.prompt,
        date: r.createdAt.toISOString(),
        source: r.source,
        score: r.totalScore,
        max: ESSAY_MAX_SCORE,
        groupEssay: !!e.batchId,
      },
    ];
  }

  /** Faqat e'lon qilingan sinovlar; sana: test qismi yoki (yozma ish bali bo'lsa) umumiy natija ochilgan payt */
  private async testResults(studentId: string): Promise<TodayResult[]> {
    const rows = await this.external.forStudent(studentId, RESULTS, { publishedOnly: true });
    if (!rows.length) return [];
    const published = await this.prisma.externalResult.findMany({
      where: { id: { in: rows.map((r) => r.id) } },
      select: { id: true, test: { select: { publishedAt: true, essayPublishedAt: true } } },
    });
    const at = new Map(published.map((p) => [p.id, p.test]));
    return rows.map((r) => ({
      kind: "TEST",
      id: r.id,
      title: r.title,
      date: openedAt(r, at.get(r.id)).toISOString(),
      takenAt: r.takenAt,
      grade: r.grade,
      scaledScore: r.scaledScore,
      percent: r.percent,
      rank: r.rank,
      participants: r.participants,
      testOnly: r.testOnly,
    }));
  }

  private async lastLesson(a: Lesson | undefined): Promise<MyToday["lastLesson"]> {
    if (!a) return null;
    // Butun guruhga qo'yilgan «1» baho emas, belgi (ota-ona ko'rinishi bilan bir xil)
    const marks = a.grade === 1 ? await markOnlyDays(this.prisma, [a]) : new Set<string>();
    return { date: ymdOf(a.date), status: a.status, grade: marks.has(markKey(a)) ? null : a.grade, note: a.note, reason: reasonOf(a) };
  }

  private async payment(sp: Profile, groupFee: number | null, today: string): Promise<TodayPayment> {
    const fee = studentFee(sp.feeUzs, groupFee, await defaultMonthlyFee(this.prisma));
    const st = payStateOf(sp, fee, today);
    return { state: st.state, feeUzs: fee, coveredUntil: st.coveredUntil, ...paymentNotice(st, today), restUzs: st.restUzs };
  }
}

type Profile = Parameters<typeof payStateOf>[0];
type Lesson = Parameters<typeof reasonOf>[0] & { groupId: string; date: Date; grade: number | null; note: string | null };
type OwnEssay = Awaited<ReturnType<TodayService["ownEssays"]>>[number];
