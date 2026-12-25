import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma } from "@onatili/db";
import { defaultMonthlyFee, effectiveFee } from "./fee";
import {
  currentMonth,
  daysBetween,
  defaultPeriodEnd,
  formatSum,
  monthBounds,
  monthLabel,
  monthOfYmd,
  MONTH_RE,
  paymentNotice,
  periodLabel,
  tashkentToday,
  type MonthIncome,
  type MyOfflineBilling,
  type OfflineLedger,
  type OfflineLedgerRow,
  type OfflinePayState,
  type PaymentPromise,
} from "@onatili/shared";
import { NotifyService } from "../notify/notify.service";
import { esc } from "../notify/telegram";
import { PrismaService } from "../prisma/prisma.service";
import { TrashService } from "../trash/trash.service";
import { dateCol, effective, pickPayment, referenceDate, ymdOf } from "./offline-period";
import { loadIncome } from "./month-income";
import { payStateOf, studentFee } from "./offline-state";
import { openPromises } from "./promises";

const fullName = (u: { firstName: string; lastName: string | null }) => [u.firstName, u.lastName].filter(Boolean).join(" ");
/** O'quvchining o'ziga ko'rinadigan to'lovlar tarixi: oxirgi shuncha davr */
const MY_HISTORY = 12;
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
  offlinePayments: { orderBy: { month: "desc" as const }, take: 24, include: { markedBy: { select: { firstName: true, lastName: true } } } },
};
type LedgerStudent = Prisma.StudentProfileGetPayload<{ select: typeof ledgerSelect }>;

/** Offline guruh o'quvchilarining oylik to'lovlari (darsda naqd yoki kartaga olinadi, ustoz belgilaydi) */
@Injectable()
export class OfflineBillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notify: NotifyService,
    private readonly trash: TrashService,
  ) {}

  private checkMonth(month: string) {
    if (!MONTH_RE.test(month)) throw new BadRequestException("Oy YYYY-MM koʻrinishida boʻlishi kerak");
  }

  async ledger(groupId: string, month: string): Promise<OfflineLedger> {
    this.checkMonth(month);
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
      .map((s) => this.ledgerRow(s, month, ref, group.monthlyFeeUzs, lessons.get(s.id), promises.get(s.id)))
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
        paid: count("PAID"),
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
    this.checkMonth(month);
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
  ): OfflineLedgerRow {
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
              paidAt: p.createdAt.toISOString(),
              markedBy: p.markedBy ? fullName(p.markedBy) : null,
              month: p.month,
              periodStart: e.start,
              periodEnd: e.end,
              paidOn: e.paidOn,
              lateDays: Math.max(0, daysBetween(e.start, e.paidOn)),
            }
          : null,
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

  async mark(
    actorId: string,
    d: { studentId: string; month?: string; periodStart?: string; periodEnd?: string; paidOn?: string; amountUzs?: number; note: string | null },
  ) {
    const s = await this.prisma.studentProfile.findUnique({
      where: { id: d.studentId },
      select: { ...studentSelect, group: { select: { id: true, monthlyFeeUzs: true } } },
    });
    if (!s) throw new NotFoundException("Oʻquvchi topilmadi");
    const today = tashkentToday();

    // Davr: berilgan sanalar; berilmasa shu oyning o'zi (eski usul). Tahrirlashda davr o'zgarmaydi, agar yangisi berilmasa
    const monthKey = d.periodStart ? monthOfYmd(d.periodStart) : d.month!;
    this.checkMonth(monthKey);
    const existing = await this.prisma.offlinePayment.findUnique({ where: { studentId_month: { studentId: d.studentId, month: monthKey } } });
    if (!existing && !s.group) throw new ConflictException("Oʻquvchi hech qaysi guruhda emas");
    const old = existing && effective(existing);
    const bounds = monthBounds(monthKey);
    const start = d.periodStart ?? old?.start ?? bounds.start;
    const end = d.periodEnd ?? (d.periodStart ? defaultPeriodEnd(start) : (old?.end ?? bounds.end));
    const paidOn = d.paidOn ?? old?.paidOn ?? today;
    if (end < start) throw new BadRequestException("Davr oxiri boshidan oldin boʻlishi mumkin emas");
    if (daysBetween(start, end) > 400) throw new BadRequestException("Davr bir yildan uzun boʻlishi mumkin emas");
    if (paidOn > today) throw new BadRequestException("Toʻlov sanasi kelajakda boʻlishi mumkin emas");

    // Bir o'quvchining ikki davri kesishmasin: aks holda bir kun ikki marta to'langan hisoblanadi
    const others = await this.prisma.offlinePayment.findMany({ where: { studentId: d.studentId, month: { not: monthKey } } });
    // Shu oyda boshqa sanadan boshlangan to'lov bor: bu tahrir emas, yangi to'lov. Uni ustidan yozib yubormaymiz
    // (bir oyda bitta yozuv), aks holda avvalgi to'lov izsiz yo'qoladi
    const sameMonth = d.periodStart && old && old.start !== start ? [old] : [];
    const clash = [...sameMonth, ...others.map(effective)].find((e) => e.start <= end && e.end >= start) ?? sameMonth[0];
    if (clash) throw new ConflictException(`Bu davr boshqa toʻlov bilan kesishadi (${periodLabel(clash.start, clash.end)}). Avval uni tekshiring`);

    const amountUzs = d.amountUzs ?? existing?.amountUzs ?? studentFee(s.feeUzs, s.group?.monthlyFeeUzs, await defaultMonthlyFee(this.prisma));
    // Summa noma'lum (guruhga oylik summa kiritilmagan): 0 so'm deb saqlanmaydi, aks holda hisobotlar buziladi
    if (amountUzs === null) throw new BadRequestException("Oylik narx nomaʼlum: Tariflarda oylik tarif yoʻq. Toʻlov summasini yozing");
    const period = { periodStart: dateCol(start), periodEnd: dateCol(end), paidOn: dateCol(paidOn) };
    // T-11: ikki marta bosish / ikki xodim bir vaqtda. Yangi yozuvni `createMany skipDuplicates` yaratadi: faqat bittasi
    // "birinchi" bo'ladi va ota-onaga xabar faqat o'sha yuboradi. Ikkinchisi tahrir (summa/davr yangilanadi, xabar yo'q).
    const base = { amountUzs, note: d.note, markedById: actorId, ...period };
    let first = false;
    if (!existing && s.group) {
      const made = await this.prisma.offlinePayment.createMany({
        data: { studentId: d.studentId, groupId: s.group.id, month: monthKey, ...base },
        skipDuplicates: true,
      });
      first = made.count === 1;
    }
    const p = await this.prisma.offlinePayment.update({ where: { studentId_month: { studentId: d.studentId, month: monthKey } }, data: base });
    const late = Math.max(0, daysBetween(start, paidOn));
    await this.prisma.auditLog.create({
      data: {
        actorId,
        action: "offline.paid",
        entity: "OfflinePayment",
        entityId: p.id,
        meta: { month: monthKey, periodStart: start, periodEnd: end, paidOn, lateDays: late, amountUzs },
      },
    });
    // Faqat birinchi belgilashda: ota-onaga "to'lov qabul qilindi"
    if (first) {
      const whole = start === bounds.start && end === bounds.end;
      const what = whole ? `${monthLabel(monthKey)} oyi` : `${periodLabel(start, end)} davri`;
      const text = `✅ <b>${esc(fullName(s.user))}</b>ning ${what} uchun toʻlovi qabul qilindi${amountUzs ? ` (${formatSum(amountUzs)} soʻm)` : ""}. Rahmat!`;
      await Promise.all(s.parents.map((l) => this.notify.send(l.parent.telegramId, text)));
    }
    return { ok: true, lateDays: late };
  }

  /** To'lov oynasi uchun: o'quvchining oxirgi to'langan davri va keyingi davr boshlanishi */
  async nextPeriod(studentId: string) {
    const s = await this.prisma.studentProfile.findUnique({
      where: { id: studentId },
      select: { ...studentSelect, group: { select: { monthlyFeeUzs: true } }, offlinePayments: { orderBy: { month: "desc" }, take: 24 } },
    });
    if (!s) throw new NotFoundException("Oʻquvchi topilmadi");
    const fee = s.group ? studentFee(s.feeUzs, s.group.monthlyFeeUzs, await defaultMonthlyFee(this.prisma)) : null;
    const cov = payStateOf(s, fee);
    // Boshlagan sanasi ham, to'lovi ham yo'q: davr bugundan emas, davomatdagi birinchi darsidan
    const first = cov.startedOn || cov.coveredUntil ? null : (await this.lessonRange([studentId])).get(studentId)?.first;
    return {
      name: fullName(s.user),
      approvedParents: s.parents.length,
      coveredUntil: cov.coveredUntil,
      nextPeriodStart: first ?? cov.nextPeriodStart,
      startedOn: cov.startedOn,
      feeUzs: fee,
      hasGroup: !!s.group,
      // Ustoz kompyuterining soati noto'g'ri bo'lishi mumkin: «bugun»ni server aytadi
      today: tashkentToday(),
    };
  }

  /** «To'landi» belgisini olib tashlash: summa, izoh va kim belgilagani Korzinkada 30 kun saqlanadi */
  async unmark(actorId: string, studentId: string, month: string) {
    this.checkMonth(month);
    const p = await this.prisma.offlinePayment.findUnique({
      where: { studentId_month: { studentId, month } },
      select: { id: true, amountUzs: true, student: { select: { user: { select: { firstName: true, lastName: true } } } } },
    });
    if (!p) throw new NotFoundException("Toʻlov belgisi topilmadi");
    const title = `${fullName(p.student.user)} — ${month} toʻlovi${p.amountUzs ? ` (${formatSum(p.amountUzs)} soʻm)` : ""}`;
    await this.trash.remove({ kind: "OFFLINE_PAYMENT", id: p.id, title, actorId });
    await this.prisma.auditLog.create({
      data: { actorId, action: "offline.unpaid", entity: "StudentProfile", entityId: studentId, meta: { month, amountUzs: p.amountUzs } },
    });
    return { ok: true };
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
    const paid = await this.prisma.offlinePayment.findMany({ where: { studentId: s.id }, orderBy: { month: "desc" }, take: 24 });
    const shown = months.filter((m) => m >= firstMonth || paid.some((p) => p.month === m));
    const today = tashkentToday();
    const fee = studentFee(s.feeUzs, s.group.monthlyFeeUzs, await defaultMonthlyFee(this.prisma));
    const st = payStateOf({ startedOn: s.startedOn, feeUzs: s.feeUzs, offlinePayments: paid }, fee, today);
    return {
      groupName: s.group.name,
      monthlyFeeUzs: fee,
      months: shown.map((m) => {
        const p = pickPayment(paid, m);
        return { month: m, paid: !!p, amountUzs: p?.amountUzs ?? null };
      }),
      pending: null,
      payment: { state: st.state, feeUzs: fee, coveredUntil: st.coveredUntil, ...paymentNotice(st, today) },
      history: paid
        .map((p) => ({ ...effective(p), amountUzs: p.amountUzs }))
        .sort((a, b) => b.end.localeCompare(a.end))
        .slice(0, MY_HISTORY),
    };
  }
}
