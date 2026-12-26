import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { OfflinePayment, Prisma } from "@onatili/db";
import {
  daysBetween,
  defaultPeriodEnd,
  formatSum,
  MONTH_RE,
  monthBounds,
  monthLabel,
  monthOfYmd,
  periodLabel,
  splitMonths,
  tashkentToday,
} from "@onatili/shared";
import { fullName } from "../common/full-name";
import { NotifyService } from "../notify/notify.service";
import { esc } from "../notify/telegram";
import { PrismaService } from "../prisma/prisma.service";
import { TrashService } from "../trash/trash.service";
import { defaultMonthlyFee } from "./fee";
import { dateCol, effective } from "./offline-period";
import { studentFee } from "./offline-state";

export interface MarkInput {
  studentId: string;
  month?: string;
  periodStart?: string;
  periodEnd?: string;
  paidOn?: string;
  amountUzs?: number;
  note: string | null;
}

const studentSelect = {
  feeUzs: true,
  user: { select: { firstName: true, lastName: true } },
  parents: { where: { status: "APPROVED" as const }, select: { parent: { select: { telegramId: true } } } },
  group: { select: { id: true, monthlyFeeUzs: true } },
  offlinePayments: true,
} satisfies Prisma.StudentProfileSelect;
type Student = Prisma.StudentProfileGetPayload<{ select: typeof studentSelect }>;

export function checkMonth(month: string) {
  if (!MONTH_RE.test(month)) throw new BadRequestException("Oy YYYY-MM koʻrinishida boʻlishi kerak");
}

/** Bitta «To'ladi» bilan yaratilgan yozuvlar (2–3 oylik to'lov): yaratilgan vaqti aynan bir xil */
const together = (a: OfflinePayment, b: OfflinePayment) => a.createdAt.getTime() === b.createdAt.getTime();

/** Oylik to'lovni belgilash va belgini olib tashlash. O'qish (ro'yxat, holat) — offline.service.ts */
@Injectable()
export class OfflineMarkService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notify: NotifyService,
    private readonly trash: TrashService,
  ) {}

  /** onlyNew: chek tasdiqlanganda. Shu davrga to'lov yozilgan bo'lsa ustidan yozilmaydi, xato qaytadi */
  async mark(actorId: string, d: MarkInput, { onlyNew = false } = {}) {
    const s = await this.prisma.studentProfile.findUnique({ where: { id: d.studentId }, select: studentSelect });
    if (!s) throw new NotFoundException("Oʻquvchi topilmadi");
    const { existing, start, end, paidOn } = this.period(s, d);
    if (existing && onlyNew) throw new ConflictException("Bu davr uchun toʻlov allaqachon belgilangan. Avval uni tekshiring");

    const amountUzs = d.amountUzs ?? existing?.amountUzs ?? studentFee(s.feeUzs, s.group?.monthlyFeeUzs, await defaultMonthlyFee(this.prisma));
    // Summa noma'lum (guruhga oylik summa kiritilmagan): 0 so'm deb saqlanmaydi, aks holda hisobotlar buziladi
    if (amountUzs === null) throw new BadRequestException("Oylik narx nomaʼlum: Tariflarda oylik tarif yoʻq. Toʻlov summasini yozing");
    // Bir necha oylik to'lov: har oyga alohida yozuv, pul o'z oyining tushumiga qo'shiladi
    const rows = splitMonths(start, end, amountUzs).map((x) => ({
      month: monthOfYmd(x.start),
      amountUzs: x.amountUzs,
      note: d.note,
      markedById: actorId,
      periodStart: dateCol(x.start),
      periodEnd: dateCol(x.end),
      paidOn: dateCol(paidOn),
    }));
    const { created, id } = await this.save(d.studentId, s.group?.id ?? existing?.groupId ?? null, rows, onlyNew);
    // T-11: ikki marta bosish / ikki xodim bir vaqtda. Yozuvni faqat bittasi yaratadi va ota-onaga xabar faqat o'sha yuboradi
    const first = !existing && created > 0;

    const late = Math.max(0, daysBetween(start, paidOn));
    await this.prisma.auditLog.create({
      data: {
        actorId,
        action: "offline.paid",
        entity: "OfflinePayment",
        entityId: id,
        meta: { month: rows[0]?.month, months: rows.length, periodStart: start, periodEnd: end, paidOn, lateDays: late, amountUzs },
      },
    });
    if (first) await this.tellParents(s, start, end, amountUzs);
    return { ok: true, lateDays: late };
  }

  /** Davr: berilgan sanalar; berilmasa shu oyning o'zi (eski usul). Tahrirlashda davr o'zgarmaydi, agar yangisi berilmasa */
  private period(s: Student, d: MarkInput) {
    const month = d.periodStart ? monthOfYmd(d.periodStart) : (d.month ?? "");
    checkMonth(month);
    const existing = s.offlinePayments.find((p) => p.month === month);
    if (!existing && !s.group) throw new ConflictException("Oʻquvchi hech qaysi guruhda emas");
    const old = existing && effective(existing);
    const today = tashkentToday();
    const bounds = monthBounds(month);
    const start = d.periodStart ?? old?.start ?? bounds.start;
    const end = d.periodEnd ?? (d.periodStart ? defaultPeriodEnd(start) : (old?.end ?? bounds.end));
    const paidOn = d.paidOn ?? old?.paidOn ?? today;
    if (end < start) throw new BadRequestException("Davr oxiri boshidan oldin boʻlishi mumkin emas");
    if (daysBetween(start, end) > 400) throw new BadRequestException("Davr bir yildan uzun boʻlishi mumkin emas");
    if (paidOn > today) throw new BadRequestException("Toʻlov sanasi kelajakda boʻlishi mumkin emas");

    // Shu oyda boshqa sanadan boshlangan to'lov bor: bu tahrir emas, yangi to'lov. Uni ustidan yozib yubormaymiz
    // (bir oyda bitta yozuv), aks holda avvalgi to'lov izsiz yo'qoladi
    const sameMonth = d.periodStart && old && old.start !== start ? [old] : [];
    // Bir o'quvchining ikki davri kesishmasin: aks holda bir kun ikki marta to'langan hisoblanadi. Faqat shu to'lovning o'zi bilan
    // yaratilgan keyingi oylar (tugma ikki marta bosilgan) kesishgan hisoblanmaydi
    const starts = new Set(splitMonths(start, end, 0).map((x) => x.start));
    const repeat = (p: OfflinePayment) => !!existing && together(p, existing) && starts.has(effective(p).start);
    const others = s.offlinePayments.filter((p) => p !== existing && !repeat(p));
    const clash = [...sameMonth, ...others.map(effective)].find((e) => e.start <= end && e.end >= start) ?? sameMonth[0];
    if (clash) throw new ConflictException(`Bu davr boshqa toʻlov bilan kesishadi (${periodLabel(clash.start, clash.end)}). Avval uni tekshiring`);
    return { existing, start, end, paidOn };
  }

  /** Yo'g'i yaratiladi (bir xil vaqt bilan), bori yangilanadi. Hammasi birga: oylarning yarmi yozilib qolmaydi */
  private save(studentId: string, groupId: string | null, rows: Omit<Prisma.OfflinePaymentUncheckedCreateInput, "studentId">[], onlyNew: boolean) {
    const createdAt = new Date();
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.offlinePayment.createMany({ data: rows.map((r) => ({ ...r, studentId, groupId, createdAt })), skipDuplicates: true });
      if (onlyNew && count < rows.length) throw new ConflictException("Bu davr uchun toʻlov hozirgina belgilandi. Avval uni tekshiring");
      let id = "";
      for (const data of rows) {
        const p = await tx.offlinePayment.update({ where: { studentId_month: { studentId, month: data.month } }, data });
        id ||= p.id;
      }
      return { created: count, id };
    });
  }

  /** Faqat birinchi belgilashda: ota-onaga "to'lov qabul qilindi" */
  private async tellParents(s: Student, start: string, end: string, amountUzs: number) {
    const month = monthOfYmd(start);
    const bounds = monthBounds(month);
    const what = start === bounds.start && end === bounds.end ? `${monthLabel(month)} oyi` : `${periodLabel(start, end)} davri`;
    const text = `✅ <b>${esc(fullName(s.user))}</b>ning ${what} uchun toʻlovi qabul qilindi${amountUzs ? ` (${formatSum(amountUzs)} soʻm)` : ""}. Rahmat!`;
    await Promise.all(s.parents.map((l) => this.notify.send(l.parent.telegramId, text)));
  }

  /**
   * «To'landi» belgisini olib tashlash: summa, izoh va kim belgilagani Korzinkada 30 kun saqlanadi.
   * whole: endigina bosilgan «Toʻladi»ni qaytarish. 2–3 oylik to'lov bo'lsa hamma oyi olinadi
   */
  async unmark(actorId: string, studentId: string, month: string, whole = false) {
    checkMonth(month);
    const s = await this.prisma.studentProfile.findUnique({ where: { id: studentId }, select: { user: studentSelect.user, offlinePayments: true } });
    const p = s?.offlinePayments.find((x) => x.month === month);
    if (!s || !p) throw new NotFoundException("Toʻlov belgisi topilmadi");
    for (const x of whole ? s.offlinePayments.filter((o) => together(o, p)) : [p]) {
      const title = `${fullName(s.user)} — ${x.month} toʻlovi${x.amountUzs ? ` (${formatSum(x.amountUzs)} soʻm)` : ""}`;
      await this.trash.remove({ kind: "OFFLINE_PAYMENT", id: x.id, title, actorId });
      await this.prisma.auditLog.create({
        data: { actorId, action: "offline.unpaid", entity: "StudentProfile", entityId: studentId, meta: { month: x.month, amountUzs: x.amountUzs } },
      });
    }
    return { ok: true };
  }
}
