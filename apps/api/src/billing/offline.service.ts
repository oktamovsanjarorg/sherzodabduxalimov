import { Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma } from "@onatili/db";
import { defaultMonthlyFee, effectiveFee } from "./fee";
import {
  currentMonth,
  daysBetween,
  ledgerBucket,
  paymentNotice,
  tashkentToday,
  type MonthIncome,
  type MyOfflineBilling,
  type OfflineLedger,
  type OfflineLedgerRow,
  type OfflinePayState,
  type PaidPeriod,
  type PaymentPromise,
} from "@onatili/shared";
import { PrismaService } from "../prisma/prisma.service";
import { lastMoneyAt, type MoneyRecord, moneyParts, paymentRest } from "./offline-money";
import { archiveSelect, finishedGroup } from "./finished";
import { effective, monthPayment, pickPayment, referenceDate, ymdOf } from "./offline-period";
import { loadIncome } from "./month-income";
import { checkMonth } from "./offline-mark.service";
import { payStateOf, payStateSelect, studentFee } from "./offline-state";
import { openPromises } from "./promises";

const fullName = (u: { firstName: string; lastName: string | null }) => [u.firstName, u.lastName].filter(Boolean).join(" ");
/** O'quvchining o'ziga ko'rinadigan to'lovlar tarixi: oxirgi shuncha davr */
const MY_HISTORY = 12;
/** Ilovadagi tarix qatori: davr, jami to'langan va hali qolgani (faqat ustoz kutayotgan bo'lsa) */
export function paidPeriod(p: MoneyRecord, feeUzs: number | null): PaidPeriod {
  const rest = paymentRest(p, feeUzs);
  return { ...effective(p), amountUzs: p.amountUzs, ...(rest?.confirmed ? { restUzs: rest.restUzs } : {}) };
}
/** Ro'yxat tartibi: ish talab qiladiganlar tepada */
const STATE_ORDER: OfflinePayState[] = ["DEBTOR", "NO_START", "DUE", "NEW", "PAID", "FREE"];

const studentSelect = {
  id: true,
  startedOn: true,
  feeUzs: true,
  user: { select: { firstName: true, lastName: true, username: true, phone: true, telegramId: true, isBlocked: true } },
  parents: { where: { status: "APPROVED" as const }, select: { parent: { select: { telegramId: true } } } },
};

const ledgerSelect = {
  ...studentSelect,
  groupId: true,
  offlinePayments: {
    orderBy: { month: "desc" as const },
    take: 24,
    include: { parts: payStateSelect.offlinePayments.select.parts, markedBy: { select: { firstName: true, lastName: true } } },
  },
};
type LedgerStudent = Prisma.StudentProfileGetPayload<{ select: typeof ledgerSelect }>;

/** Offline guruh o'quvchilarining oylik to'lovlari: ro'yxat, holat, narx. Belgilash va qaytarish — offline-mark.service.ts */
@Injectable()
export class OfflineBillingService {
  constructor(private readonly prisma: PrismaService) {}

  async ledger(groupId: string, month: string): Promise<OfflineLedger> {
    checkMonth(month);
    const g = await this.prisma.group.findUnique({ where: { id: groupId }, select: { id: true, name: true, monthlyFeeUzs: true } });
    if (!g) throw new NotFoundException("Guruh topilmadi");
    const defaultFee = await defaultMonthlyFee(this.prisma);
    // monthlyFeeUzs: amaldagi narx (guruhniki yoki umumiy); ownFeeUzs: faqat shu guruhga yozilgan narx
    const group = { id: g.id, name: g.name, monthlyFeeUzs: effectiveFee(g.monthlyFeeUzs, defaultFee), ownFeeUzs: g.monthlyFeeUzs, defaultFeeUzs: defaultFee };
    // Hozirgi a'zolar + shu oyda shu guruhda to'lagan, keyin chiqib ketganlar
    const students = await this.prisma.studentProfile.findMany({
      where: { OR: [{ groupId }, { offlinePayments: { some: { groupId, month } } }] },
      // Davr o'quvchining o'z sanasidan: oy chegarasidan o'tadi, shuning uchun hamma to'lovlari olinadi (so'nggi 2 yil)
      select: ledgerSelect,
    });
    const ref = referenceDate(month);
    const lessons = await this.lessonRange(students.map((s) => s.id));
    // Va'da bugungi qarzga tegishli: o'tgan oy hisobotida ko'rsatilmaydi
    const promises = month === currentMonth() ? await openPromises(this.prisma, students, tashkentToday()) : new Map<string, PaymentPromise>();
    const studying = new Set(students.filter((s) => s.groupId === groupId && !s.user.isBlocked).map((s) => s.id));
    const rows = students
      .map((s) => ({ inGroup: s.groupId === groupId, ...this.ledgerRow(s, month, ref, group.monthlyFeeUzs, lessons.get(s.id), promises.get(s.id)) }))
      // Guruhdan chiqqan, tugatgan yoki bloklangan o'quvchi faqat to'lagan oyining hisobotida qoladi, qarzdor bo'lib chiqmaydi
      .filter((r) => r.paid || studying.has(r.studentId))
      // O'tgan oy hisobotida keyin boshlaganlar ko'rinmaydi
      .filter((r) => r.paid || month === currentMonth() || !r.startedOn || r.startedOn <= ref)
      // Qarzdorlar tepada, ichida eng uzoq muddati o'tgani birinchi
      .sort((a, b) => STATE_ORDER.indexOf(a.state) - STATE_ORDER.indexOf(b.state) || b.days - a.days || a.name.localeCompare(b.name));
    const count = (...st: OfflinePayState[]) => rows.filter((r) => st.includes(r.state)).length;
    const last = await this.prisma.auditLog.findFirst({ where: { action: "offline.remind", entityId: `${groupId}:${month}` }, orderBy: { createdAt: "desc" } });
    return {
      group,
      month,
      rows,
      totals: {
        students: rows.length,
        paid: rows.filter((r) => ledgerBucket(r) === "PAID").length,
        partial: rows.filter((r) => ledgerBucket(r) === "PARTIAL").length,
        debtors: count("DEBTOR"),
        waiting: count("NEW", "DUE"),
        free: count("FREE"),
        noStart: count("NO_START"),
      },
      lastReminderAt: last?.createdAt.toISOString() ?? null,
    };
  }

  /**
   * «Dekabr uchun»: shu oy tushumi (hamma guruh, online va esse) yoki bitta guruhniki. 25.11–24.12 davri dekabrda ham
   * «to'lagan» ko'rinadi, lekin puli faqat noyabrga qo'shiladi (aks holda ikki oyda 2 marta: 500 ming → 1 mln)
   */
  async income(month: string, groupId?: string): Promise<MonthIncome> {
    checkMonth(month);
    const [income] = await loadIncome(this.prisma, [month], groupId);
    if (!income) throw new NotFoundException("Oy topilmadi");
    return income;
  }

  private ledgerRow(
    s: LedgerStudent,
    month: string,
    ref: string,
    groupFee: number | null,
    lesson?: { first: string; last: string },
    promise?: PaymentPromise,
  ): Omit<OfflineLedgerRow, "inGroup"> {
    const p = pickPayment(s.offlinePayments, month);
    const e = p && effective(p);
    const fee = s.feeUzs ?? groupFee;
    const st = payStateOf(s, fee, ref);
    return {
      studentId: s.id,
      name: fullName(s.user),
      username: s.user.username,
      phone: s.user.phone,
      approvedParents: s.parents.length,
      paid:
        p && e
          ? {
              amountUzs: p.amountUzs,
              note: p.note,
              paidAt: lastMoneyAt(p).toISOString(),
              markedBy: p.markedBy ? fullName(p.markedBy) : null,
              month: p.month,
              periodStart: e.start,
              periodEnd: e.end,
              paidOn: e.paidOn,
              lateDays: Math.max(0, daysBetween(e.start, e.paidOn)),
              parts: moneyParts(p).map((x) => ({ amountUzs: x.amountUzs, paidOn: x.paidOn })),
            }
          : null,
      partials: st.partials,
      coveredUntil: st.coveredUntil,
      overdueDays: p ? null : st.overdueDays,
      nextPeriodStart: st.nextPeriodStart,
      startedOn: st.startedOn,
      state: st.state,
      days: st.days,
      feeUzs: fee,
      ownFeeUzs: s.feeUzs,
      firstLesson: lesson?.first ?? null,
      lastLesson: lesson?.last ?? null,
      promise: st.state === "PAID" || st.state === "FREE" ? null : (promise ?? null),
    };
  }

  /** Davomat bo'yicha kelgan birinchi va oxirgi darsi: boshlagan sanani taklif qilish, ketib qolganini ko'rish uchun */
  private async lessonRange(studentIds: string[]) {
    const rows = await this.prisma.attendance.groupBy({
      by: ["studentId"],
      where: { studentId: { in: studentIds }, status: { in: ["PRESENT", "LATE"] } },
      _min: { date: true },
      _max: { date: true },
    });
    return new Map(rows.flatMap((r) => (r._min.date && r._max.date ? [[r.studentId, { first: ymdOf(r._min.date), last: ymdOf(r._max.date) }] as const] : [])));
  }

  /** O'quvchining o'z narxi: 0 — bepul, null — guruhniki */
  async setStudentFee(actorId: string, studentId: string, feeUzs: number | null) {
    const { count } = await this.prisma.studentProfile.updateMany({ where: { id: studentId }, data: { feeUzs } });
    if (!count) throw new NotFoundException("Oʻquvchi topilmadi");
    await this.prisma.auditLog.create({ data: { actorId, action: "student.fee", entity: "StudentProfile", entityId: studentId, meta: { feeUzs } } });
    return { ok: true };
  }

  async setFee(actorId: string, groupId: string, monthlyFeeUzs: number | null) {
    const { count } = await this.prisma.group.updateMany({ where: { id: groupId }, data: { monthlyFeeUzs } });
    if (!count) throw new NotFoundException("Guruh topilmadi");
    await this.prisma.auditLog.create({ data: { actorId, action: "group.fee", entity: "Group", entityId: groupId, meta: { monthlyFeeUzs } } });
    return { ok: true };
  }

  /** To'lov oynasi uchun: o'quvchining oxirgi to'langan davri va keyingi davr boshlanishi */
  async nextPeriod(studentId: string) {
    const s = await this.prisma.studentProfile.findUnique({
      where: { id: studentId },
      select: { ...studentSelect, ...archiveSelect, group: { select: { monthlyFeeUzs: true } }, offlinePayments: payStateSelect.offlinePayments },
    });
    if (!s) throw new NotFoundException("Oʻquvchi topilmadi");
    // Arxivdagi o'quvchi: narx o'zi o'qigan guruhniki
    const group = s.group ?? (await finishedGroup(this.prisma, s));
    const fee = group ? studentFee(s.feeUzs, group.monthlyFeeUzs, await defaultMonthlyFee(this.prisma)) : null;
    const cov = payStateOf(s, fee);
    // Boshlagan sanasi ham, to'lovi ham yo'q: davr bugundan emas, davomatdagi birinchi darsidan
    const first = cov.startedOn || cov.coveredUntil ? null : (await this.lessonRange([studentId])).get(studentId)?.first;
    return {
      name: fullName(s.user),
      approvedParents: s.parents.length,
      coveredUntil: cov.coveredUntil,
      nextPeriodStart: first ?? cov.nextPeriodStart,
      startedOn: cov.startedOn,
      partials: cov.partials,
      feeUzs: fee,
      hasGroup: !!s.group,
      // Ustoz kompyuterining soati noto'g'ri bo'lishi mumkin: «bugun»ni server aytadi
      today: tashkentToday(),
    };
  }

  /** O'quvchining o'zi uchun: to'lov muddati, to'langan davrlar va oxirgi 3 oy */
  async mine(userId: string): Promise<MyOfflineBilling | null> {
    const s = await this.prisma.studentProfile.findUnique({
      where: { userId },
      select: { id: true, startedOn: true, feeUzs: true, createdAt: true, group: { select: { name: true, isActive: true, monthlyFeeUzs: true } } },
    });
    if (!s?.group?.isActive) return null;
    if (s.feeUzs === 0) return { groupName: s.group.name, monthlyFeeUzs: 0, months: [], pending: null };
    // O'qishni boshlashdan oldingi oylar "to'lanmagan" bo'lib ko'rinmasin (admin sahifasidagi qoida bilan bir xil)
    const firstMonth = s.startedOn ? s.startedOn.toISOString().slice(0, 7) : currentMonth(s.createdAt);
    const now = currentMonth();
    const months = [0, 1, 2].map((i) => {
      const d = new Date(`${now}-15T00:00:00Z`);
      d.setUTCMonth(d.getUTCMonth() - i);
      return d.toISOString().slice(0, 7);
    });
    const paid = await this.prisma.offlinePayment.findMany({ where: { studentId: s.id }, ...payStateSelect.offlinePayments });
    const shown = months.filter((m) => m >= firstMonth || paid.some((p) => p.month === m));
    const today = tashkentToday();
    const fee = studentFee(s.feeUzs, s.group.monthlyFeeUzs, await defaultMonthlyFee(this.prisma));
    const st = payStateOf({ startedOn: s.startedOn, feeUzs: s.feeUzs, offlinePayments: paid }, fee, today);
    return {
      groupName: s.group.name,
      monthlyFeeUzs: fee,
      months: shown.map((m) => {
        const p = monthPayment(paid, m);
        return { month: m, paid: !!p, amountUzs: p?.amountUzs ?? null };
      }),
      pending: null,
      payment: { state: st.state, feeUzs: fee, coveredUntil: st.coveredUntil, ...paymentNotice(st, today), restUzs: st.restUzs },
      history: paid
        .map((p) => paidPeriod(p, fee))
        .sort((a, b) => b.end.localeCompare(a.end))
        .slice(0, MY_HISTORY),
    };
  }
}
