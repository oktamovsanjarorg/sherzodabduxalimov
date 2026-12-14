import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { canPreviewParents, childHighlights, periodLabel, tashkentToday, type ChildDetail, type ChildPayments, type ChildView } from "@onatili/shared";
import { fullName } from "../advisor/facts";
import type { JwtUser } from "../auth/decorators";
import { defaultMonthlyFee } from "../billing/fee";
import { effective, ymdOf } from "../billing/offline-period";
import { payStateOf, studentFee } from "../billing/offline-state";
import { ExternalStudentService } from "../external/external-student.service";
import { PrismaService } from "../prisma/prisma.service";
import { userSearchWhere } from "../users/user-search";
import { childEssays, pendingTests } from "./child-essays";

const DAY = 86_400_000;
/** Shuncha va undan ko'p o'quvchiga bir kunda faqat «1» qo'yilgan bo'lsa — bu baho emas, belgi */
const MARK_ONLY_MIN = 5;

/**
 * Ota-ona paneli: bitta farzand haqida hamma narsa — davomat, offline testlar, ustoz baholagan esselar, to'lov holati.
 * Faqat tasdiqlangan ota-onaga (va «ota-ona ko'rinishi»ni ochgan xodimga: canPreviewParents). O'quvchi ko'rmaydigan narsa (e'lon qilinmagan test, ustoz baholamagan esse) bu yerda ham yo'q
 */
@Injectable()
export class ChildViewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly externalStudent: ExternalStudentService,
  ) {}

  async detail(user: JwtUser, studentId: string): Promise<ChildDetail> {
    if (!canPreviewParents(user)) await this.assertParent(user.sub, studentId);
    const sp = await this.studentFor(studentId);
    const [attendance, tests, pending, essays, payments] = await Promise.all([
      this.attendance(studentId),
      this.externalStudent.forStudent(studentId, 20, { publishedOnly: true }),
      pendingTests(this.prisma, studentId),
      childEssays(this.prisma, studentId, sp.userId),
      this.payments(studentId, sp),
    ]);
    const base = { attendance, tests, essays, payments };
    return {
      id: studentId,
      name: fullName(sp.user),
      groupName: sp.group?.name ?? null,
      schedule: sp.group?.schedule ?? null,
      ...base,
      pendingTests: pending,
      highlights: childHighlights(base, tashkentToday()),
    };
  }

  /** Ism, @username yoki telefon bo'yicha o'quvchilar (xodimning ota-ona ko'rinishi) */
  async search(q: string | undefined): Promise<ChildView[]> {
    const where = userSearchWhere(q);
    if (!where) return [];
    const rows = await this.prisma.studentProfile.findMany({
      where: { user: { role: "STUDENT", isBlocked: false, AND: [where] } },
      select: { id: true, user: { select: { firstName: true, lastName: true } }, group: { select: { name: true } } },
      orderBy: { user: { firstName: "asc" } },
      take: 20,
    });
    return rows.map((r) => ({ id: r.id, name: fullName(r.user), status: "APPROVED", groupName: r.group?.name ?? null }));
  }

  private async assertParent(parentId: string, studentId: string) {
    const link = await this.prisma.parentLink.findUnique({ where: { parentId_studentId: { parentId, studentId } }, select: { status: true } });
    if (!link || link.status === "REJECTED") throw new NotFoundException("Farzand topilmadi");
    if (link.status !== "APPROVED") throw new ForbiddenException("Ustoz tasdiqlashi kutilmoqda");
  }

  private async studentFor(studentId: string) {
    const sp = await this.prisma.studentProfile.findUnique({
      where: { id: studentId },
      select: {
        userId: true,
        startedOn: true,
        feeUzs: true,
        user: { select: { firstName: true, lastName: true } },
        group: { select: { name: true, schedule: true, monthlyFeeUzs: true } },
      },
    });
    if (!sp) throw new NotFoundException("Farzand topilmadi");
    return sp;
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

  private async payments(studentId: string, sp: Awaited<ReturnType<ChildViewService["studentFor"]>>): Promise<ChildPayments> {
    const { userId, group, startedOn, feeUzs } = sp;
    const sub = await this.prisma.subscription.findFirst({
      where: { userId, status: "ACTIVE", endsAt: { gt: new Date() } },
      orderBy: { endsAt: "desc" },
      select: { endsAt: true, plan: { select: { name: true } } },
    });
    const subscription = sub ? { planName: sub.plan.name, endsAt: sub.endsAt.toISOString() } : null;
    if (!group) return { offline: null, subscription };
    const pays = await this.prisma.offlinePayment.findMany({ where: { studentId }, orderBy: { month: "desc" }, take: 12 });
    const fee = studentFee(feeUzs, group.monthlyFeeUzs, await defaultMonthlyFee(this.prisma));
    const st = payStateOf({ startedOn, feeUzs, offlinePayments: pays }, fee);
    return {
      offline: {
        feeUzs: fee,
        coveredUntil: st.coveredUntil,
        // Hech to'lamagan o'quvchida «kechikkan» deyilmaydi: ustoz to'lovni hali kiritmagan bo'lishi mumkin
        overdueDays: st.state === "DEBTOR" ? st.overdueDays : null,
        history: pays
          .map((p) => ({ p, e: effective(p) }))
          .sort((a, b) => b.e.end.localeCompare(a.e.end))
          .map(({ p, e }) => ({ period: periodLabel(e.start, e.end), amountUzs: p.amountUzs, paidOn: e.paidOn })),
      },
      subscription,
    };
  }
}
