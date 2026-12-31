import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { OfflinePayment, Prisma } from "@onatili/db";
import {
  daysBetween,
  defaultPeriodEnd,
  formatSum,
  isDiscountNote,
  MONTH_RE,
  monthBounds,
  monthLabel,
  monthOfYmd,
  monthTitle,
  type PaidRow,
  paidRows,
  periodLabel,
  splitMonths,
  tashkentToday,
} from "@onatili/shared";
import { fullName } from "../common/full-name";
import { NotifyService } from "../notify/notify.service";
import { esc } from "../notify/telegram";
import { PrismaService } from "../prisma/prisma.service";
import { TrashService } from "../trash/trash.service";
import { reopenChatReceipt } from "./chat-receipt-link";
import { defaultMonthlyFee } from "./fee";
import { archiveSelect, finishedGroup } from "./finished";
import { dateCol, effective } from "./offline-period";
import { studentFee } from "./offline-state";
import { OfflineRestService } from "./offline-rest.service";

export interface MarkInput {
  studentId: string;
  month?: string;
  periodStart?: string;
  periodEnd?: string;
  paidOn?: string;
  amountUzs?: number;
  note: string | null;
  /** Narxdan kam bo'lsa ham qarz yozilmaydi. Berilmasa izohdan aniqlanadi («Chegirma, ...») */
  discount?: boolean;
  /** Chek yuborilgan paytdagi oylik narx: keyin oshirilgan bo'lsa ham o'quvchi eski narxda to'lagan */
  feeUzs?: number;
  receiptKey?: string;
}
interface MarkOptions {
  /** Chek tasdiqlanganda: shu davrga to'lov yozilgan bo'lsa ustidan yozilmaydi, xato qaytadi */
  onlyNew?: boolean;
  /** To'lov bilan bitta tranzaksiyada bajariladi; xato bersa to'lov ham yozilmaydi */
  guard?: (tx: Prisma.TransactionClient) => Promise<void>;
}

const studentSelect = {
  ...archiveSelect,
  feeUzs: true,
  user: { select: { firstName: true, lastName: true } },
  parents: { where: { status: "APPROVED" as const }, select: { parent: { select: { telegramId: true } } } },
  group: { select: { id: true, monthlyFeeUzs: true } },
  offlinePayments: { include: { parts: { select: { id: true } } } },
} satisfies Prisma.StudentProfileSelect;
type Student = Prisma.StudentProfileGetPayload<{ select: typeof studentSelect }>;
type Data = Omit<Prisma.OfflinePaymentUncheckedCreateInput, "studentId">;

export function checkMonth(month: string) {
  if (!MONTH_RE.test(month)) throw new BadRequestException("Oy YYYY-MM koʻrinishida boʻlishi kerak");
}

/** Bitta «To'ladi» bilan yaratilgan yozuvlar (2–3 oylik to'lov): yaratilgan vaqti aynan bir xil */
const together = (a: OfflinePayment, b: OfflinePayment) => a.createdAt.getTime() === b.createdAt.getTime();

async function assertNotOthers(tx: Prisma.TransactionClient, studentId: string, rows: Data[], actorId: string) {
  const other = await tx.offlinePayment.findFirst({
    where: { studentId, month: { in: rows.map((r) => r.month) }, markedById: { not: actorId } },
    select: { month: true, amountUzs: true, markedBy: { select: { firstName: true, lastName: true } } },
  });
  if (!other?.markedBy) return;
  throw new ConflictException(
    `${monthTitle(other.month)} toʻlovini ${fullName(other.markedBy)} yozib boʻlgan (${formatSum(other.amountUzs)} soʻm). Ustidan yozilmadi: sahifani yangilab tekshiring`,
  );
}

/** Oylik to'lovni belgilash va belgini olib tashlash. Oyning qolgan puli — offline-rest.service.ts, o'qish — offline.service.ts */
@Injectable()
export class OfflineMarkService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notify: NotifyService,
    private readonly trash: TrashService,
    private readonly rest: OfflineRestService,
  ) {}

  async mark(actorId: string, d: MarkInput, { onlyNew = false, guard }: MarkOptions = {}) {
    const s = await this.prisma.studentProfile.findUnique({ where: { id: d.studentId }, select: studentSelect });
    if (!s) throw new NotFoundException("Oʻquvchi topilmadi");
    // Chek arxivdagi o'quvchiniki bo'lsa, pul o'zi o'qigan guruhga yoziladi. Qo'lda (cheksiz) yozish avvalgidek yopiq
    const group = s.group ?? (d.receiptKey ? await finishedGroup(this.prisma, s) : null);
    const { existing, start, end, paidOn } = this.period({ ...s, group }, d);
    if (existing && onlyNew) throw new ConflictException("Bu davr uchun toʻlov allaqachon belgilangan. Avval uni tekshiring");

    const feeUzs = d.feeUzs ?? studentFee(s.feeUzs, group?.monthlyFeeUzs, await defaultMonthlyFee(this.prisma));
    const amountUzs = d.amountUzs ?? existing?.amountUzs ?? feeUzs;
    // Summa noma'lum (guruhga oylik summa kiritilmagan): 0 so'm deb saqlanmaydi, aks holda hisobotlar buziladi
    if (amountUzs === null) throw new BadRequestException("Oylik narx nomaʼlum: Tariflarda oylik tarif yoʻq. Toʻlov summasini yozing");
    // Bo'lib to'langan oy: summani ustidan yozsak, olingan pullardan biri yo'qoladi
    if (existing?.parts.length && existing.amountUzs !== amountUzs)
      throw new ConflictException("Bu oyga bir necha marta pul yozilgan. Yangi pulni «Qisman» boʻlimidagi «Qolgani» bilan qoʻshing");
    // Chek puli ustidan boshqa summa yozilsa, chek pulsiz qoladi: eski ochiq oynadan bosilgan bo'lishi mumkin
    if (existing?.receiptKey && !d.receiptKey && existing.amountUzs !== amountUzs)
      throw new ConflictException(`Bu davrga chekdan ${formatSum(existing.amountUzs)} soʻm yozilgan. Oʻzgartirish uchun avval uni bekor qiling`);
    // Bir necha oylik to'lov: har oyga alohida yozuv, pul o'z oyining tushumiga qo'shiladi
    const rows = paidRows({ start, end, amountUzs, feeUzs, discount: d.discount ?? isDiscountNote(d.note) });
    const data = rows.map((x) =>
      this.row(x, actorId, existing && x.start === start ? { ...d, receiptKey: d.receiptKey ?? existing.receiptKey ?? undefined } : d, paidOn),
    );
    const { created, id } = await this.save(d.studentId, group?.id ?? existing?.groupId ?? null, data, { onlyNew, guard }, actorId);
    // T-11: ikki marta bosish / ikki xodim bir vaqtda. Yozuvni faqat bittasi yaratadi va ota-onaga xabar faqat o'sha yuboradi
    const first = !existing && created > 0;

    const late = Math.max(0, daysBetween(start, paidOn));
    const until = rows.at(-1)?.end ?? end;
    await this.prisma.auditLog.create({
      data: {
        actorId,
        action: "offline.paid",
        entity: "OfflinePayment",
        entityId: id,
        meta: { month: monthOfYmd(start), months: rows.length, periodStart: start, periodEnd: until, paidOn, lateDays: late, amountUzs },
      },
    });
    if (first) await this.tellParents(id, s, rows, amountUzs);
    return { ok: true, lateDays: late, created: first };
  }

  private row(x: PaidRow, actorId: string, d: MarkInput, paidOn: string): Data {
    return {
      month: monthOfYmd(x.start),
      amountUzs: x.amountUzs,
      priceUzs: x.priceUzs,
      rest: x.rest,
      note: d.note,
      markedById: actorId,
      receiptKey: d.receiptKey ?? null,
      periodStart: dateCol(x.start),
      periodEnd: dateCol(x.end),
      paidOn: dateCol(paidOn),
    };
  }

  /** Davr: berilgan sanalar; berilmasa shu oyning o'zi (eski usul). Tahrirlashda davr o'zgarmaydi, agar yangisi berilmasa */
  private period(s: Pick<Student, "offlinePayments"> & { group: unknown }, d: MarkInput) {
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
  private save(studentId: string, groupId: string | null, rows: Data[], { onlyNew, guard }: MarkOptions, actorId: string) {
    const createdAt = new Date();
    return this.prisma.$transaction(async (tx) => {
      await guard?.(tx);
      const { count } = await tx.offlinePayment.createMany({ data: rows.map((r) => ({ ...r, studentId, groupId, createdAt })), skipDuplicates: true });
      if (onlyNew && count < rows.length) throw new ConflictException("Bu davr uchun toʻlov hozirgina belgilandi. Avval uni tekshiring");
      // Boshqa xodim yozgan oy (shu lahzada yoki oyna ochilgandan keyin): jimgina ustidan yozilmaydi. Tranzaksiya to'liq qaytadi
      await assertNotOthers(tx, studentId, rows, actorId);
      let id = "";
      // Shu orada qolgan pul yozilgan bo'lishi mumkin: jami summa ustidan yozilmasin
      const split = { parts: { some: {} }, OR: rows.map((r) => ({ month: r.month, amountUzs: { not: r.amountUzs } })) };
      if (await tx.offlinePayment.count({ where: { studentId, ...split } })) throw new ConflictException("Bu oyga hozirgina pul yozildi. Sahifani yangilang");
      for (const data of rows) {
        const p = await tx.offlinePayment.update({ where: { studentId_month: { studentId, month: data.month } }, data });
        id ||= p.id;
      }
      return { created: count, id };
    });
  }

  /** Faqat birinchi belgilashda: ota-onaga "to'lov qabul qilindi", qisman bo'lsa qancha qolgani bilan */
  private async tellParents(id: string, s: Student, rows: PaidRow[], amountUzs: number) {
    const start = rows[0]?.start ?? "";
    const end = rows.at(-1)?.end ?? "";
    const month = monthOfYmd(start);
    const bounds = monthBounds(month);
    const what = start === bounds.start && end === bounds.end ? `${monthLabel(month)} oyi` : `${periodLabel(start, end)} davri`;
    const left = rows.reduce((t, x) => t + (x.rest === "WAIT" ? (x.priceUzs ?? 0) - x.amountUzs : 0), 0);
    const tail = left ? ` Yana ${formatSum(left)} soʻm qoldi.` : " Rahmat!";
    const text = `✅ <b>${esc(fullName(s.user))}</b>ning ${what} uchun toʻlovi qabul qilindi${amountUzs ? ` (${formatSum(amountUzs)} soʻm)` : ""}.${tail}`;
    await Promise.all(s.parents.map((l) => this.notify.sendHeld(`off:${id}`, l.parent.telegramId, text)));
  }

  /**
   * «To'landi» belgisini olib tashlash: summa, izoh va kim belgilagani Korzinkada saqlanadi. Bo'lib to'langan oyda faqat
   * oxirgi pul olinadi. whole: endigina bosilgan «Toʻladi»ni qaytarish, 2–3 oylik to'lov bo'lsa hamma oyi olinadi.
   * own («Qaytarish»): faqat shu xodimning o'zi yozgan oxirgi puli, boshqasiniki joyida qoladi
   */
  async unmark(actorId: string, studentId: string, month: string, { whole = false, own = false } = {}) {
    checkMonth(month);
    const s = await this.prisma.studentProfile.findUnique({ where: { id: studentId }, select: { user: studentSelect.user, offlinePayments: true } });
    const p = s?.offlinePayments.find((x) => x.month === month);
    if (!s || !p) throw new NotFoundException("Toʻlov belgisi topilmadi");
    const months = whole ? s.offlinePayments.filter((o) => together(o, p)) : [p];
    if (own) return this.undoOwn(actorId, studentId, fullName(s.user), months);
    if (await this.rest.removeLast(actorId, p.id)) return { ok: true };
    for (const x of months) await this.toTrash(actorId, studentId, fullName(s.user), x);
    return { ok: true };
  }

  private async undoOwn(actorId: string, studentId: string, name: string, months: OfflinePayment[]) {
    let removed = 0;
    for (const x of months) {
      if (await this.prisma.offlinePaymentPart.count({ where: { paymentId: x.id } })) {
        if (await this.rest.removeLast(actorId, x.id, actorId)) removed++;
      } else if (x.markedById === actorId) {
        await this.toTrash(actorId, studentId, name, x);
        removed++;
      }
    }
    if (!removed) throw new ConflictException("Bu pulni boshqa xodim yozgan: «Qaytarish» faqat oʻzingiz yozganini oladi");
    return { ok: true };
  }

  /** Bekor qilingan chekdan yozilgan hamma pul olinadi; shu oyga boshqa pul ham berilgan bo'lsa, u qoladi */
  async removeReceipt(actorId: string, receiptKey: string) {
    const pays = await this.prisma.offlinePayment.findMany({
      where: { OR: [{ receiptKey }, { parts: { some: { receiptKey } } }] },
      include: { parts: true, student: { select: { user: studentSelect.user } } },
    });
    for (const p of pays) {
      const mine = p.parts.filter((x) => x.receiptKey === receiptKey);
      if (p.parts.length > mine.length) for (const x of mine) await this.rest.removePart(actorId, p.id, x.id);
      else await this.toTrash(actorId, p.studentId, fullName(p.student.user), p);
    }
    return pays.length;
  }

  private async toTrash(actorId: string, studentId: string, name: string, x: OfflinePayment) {
    const title = `${name} — ${x.month} toʻlovi${x.amountUzs ? ` (${formatSum(x.amountUzs)} soʻm)` : ""}`;
    await this.trash.remove({ kind: "OFFLINE_PAYMENT", id: x.id, title, actorId });
    await this.notify.release(`off:${x.id}`);
    await reopenChatReceipt(this.prisma, x.receiptKey);
    await this.prisma.auditLog.create({
      data: { actorId, action: "offline.unpaid", entity: "StudentProfile", entityId: studentId, meta: { month: x.month, amountUzs: x.amountUzs } },
    });
  }
}
