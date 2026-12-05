import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { defaultMonthlyFee, effectiveFee } from "./fee";
import {
  currentMonth,
  daysBetween,
  defaultPeriodEnd,
  formatCard,
  formatSum,
  monthBounds,
  monthLabel,
  monthOfYmd,
  MONTH_RE,
  periodLabel,
  shortDate,
  tashkentToday,
  type MyOfflineBilling,
  type OfflineLedger,
} from "@onatili/shared";
import { NotifyService } from "../notify/notify.service";
import { esc } from "../notify/telegram";
import { PrismaService } from "../prisma/prisma.service";
import { TrashService } from "../trash/trash.service";
import { coverage, dateCol, effective, pickPayment, referenceDate, ymdOf } from "./offline-period";

const fullName = (u: { firstName: string; lastName: string | null }) => [u.firstName, u.lastName].filter(Boolean).join(" ");
/** Bir guruh-oy uchun eslatmalar orasidagi eng kam vaqt: ota-onalarni bezovta qilmaslik uchun */
const REMIND_COOLDOWN_MS = 20 * 3600_000;

const studentSelect = {
  id: true,
  startedOn: true,
  user: { select: { firstName: true, lastName: true, username: true, phone: true, telegramId: true } },
  parents: { where: { status: "APPROVED" as const }, select: { parent: { select: { telegramId: true } } } },
};

/** Offline guruh o'quvchilarining oylik to'lovlari (darsda naqd yoki kartaga olinadi, ustoz belgilaydi) */
@Injectable()
export class OfflineBillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notify: NotifyService,
    private readonly trash: TrashService,
  ) {}

  private checkMonth(month: string) {
    if (!MONTH_RE.test(month)) throw new BadRequestException("Oy YYYY-MM ko'rinishida bo'lishi kerak");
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
      select: {
        ...studentSelect,
        offlinePayments: { orderBy: { month: "desc" }, take: 24, include: { markedBy: { select: { firstName: true, lastName: true } } } },
      },
    });
    const today = tashkentToday();
    const ref = referenceDate(month, today);
    let sumHere = 0;
    const rows = students
      .map((s) => {
        const p = pickPayment(s.offlinePayments, month, today);
        const started = s.startedOn ? ymdOf(s.startedOn) : null;
        const cov = coverage(s.offlinePayments, ref, started);
        // Yig'ilgan summa: davri SHU OYDA boshlangan, shu guruhda olingan to'lovlar. 25.11–24.12 davri dekabrda ham
        // «to'lagan» ko'rinadi, lekin summasi faqat noyabrga qo'shiladi (aks holda ikki oyda 2 marta: 500 ming → 1 mln)
        for (const x of s.offlinePayments) if (x.month === month && x.groupId === groupId) sumHere += x.amountUzs;
        const e = p && effective(p);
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
          coveredUntil: cov.coveredUntil,
          overdueDays: p ? null : cov.overdueDays,
          nextPeriodStart: cov.nextPeriodStart,
          startedOn: started,
        };
      })
      // Qarzdorlar tepada, ichida eng uzoq muddati o'tgani birinchi
      .sort((a, b) => Number(!!a.paid) - Number(!!b.paid) || (b.overdueDays ?? -1) - (a.overdueDays ?? -1) || a.name.localeCompare(b.name));
    const paid = rows.filter((r) => r.paid);
    const last = await this.prisma.auditLog.findFirst({ where: { action: "offline.remind", entityId: `${groupId}:${month}` }, orderBy: { createdAt: "desc" } });
    return {
      group,
      month,
      rows,
      totals: { students: rows.length, paid: paid.length, debtors: rows.length - paid.length, sumUzs: sumHere },
      lastReminderAt: last?.createdAt.toISOString() ?? null,
    };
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
    if (!s) throw new NotFoundException("O'quvchi topilmadi");
    const today = tashkentToday();

    // Davr: berilgan sanalar; berilmasa shu oyning o'zi (eski usul). Tahrirlashda davr o'zgarmaydi, agar yangisi berilmasa
    const monthKey = d.periodStart ? monthOfYmd(d.periodStart) : d.month!;
    this.checkMonth(monthKey);
    const existing = await this.prisma.offlinePayment.findUnique({ where: { studentId_month: { studentId: d.studentId, month: monthKey } } });
    if (!existing && !s.group) throw new ConflictException("O'quvchi hech qaysi guruhda emas");
    const old = existing && effective(existing);
    const bounds = monthBounds(monthKey);
    const start = d.periodStart ?? old?.start ?? bounds.start;
    const end = d.periodEnd ?? (d.periodStart ? defaultPeriodEnd(start) : (old?.end ?? bounds.end));
    const paidOn = d.paidOn ?? old?.paidOn ?? today;
    if (end < start) throw new BadRequestException("Davr oxiri boshidan oldin bo'lishi mumkin emas");
    if (daysBetween(start, end) > 400) throw new BadRequestException("Davr bir yildan uzun bo'lishi mumkin emas");
    if (paidOn > today) throw new BadRequestException("To'lov sanasi kelajakda bo'lishi mumkin emas");

    // Bir o'quvchining ikki davri kesishmasin: aks holda bir kun ikki marta to'langan hisoblanadi
    const others = await this.prisma.offlinePayment.findMany({ where: { studentId: d.studentId, month: { not: monthKey } } });
    // Shu oyda boshqa sanadan boshlangan to'lov bor: bu tahrir emas, yangi to'lov. Uni ustidan yozib yubormaymiz
    // (bir oyda bitta yozuv), aks holda avvalgi to'lov izsiz yo'qoladi
    const sameMonth = d.periodStart && old && old.start !== start ? [old] : [];
    const clash = [...sameMonth, ...others.map(effective)].find((e) => e.start <= end && e.end >= start) ?? sameMonth[0];
    if (clash) throw new ConflictException(`Bu davr boshqa to'lov bilan kesishadi (${periodLabel(clash.start, clash.end)}). Avval uni tekshiring`);

    const amountUzs = d.amountUzs ?? existing?.amountUzs ?? effectiveFee(s.group?.monthlyFeeUzs, await defaultMonthlyFee(this.prisma));
    // Summa noma'lum (guruhga oylik summa kiritilmagan): 0 so'm deb saqlanmaydi, aks holda hisobotlar buziladi
    if (amountUzs === null) throw new BadRequestException("Oylik narx noma'lum: Tariflarda oylik tarif yo'q. To'lov summasini yozing");
    const period = { periodStart: dateCol(start), periodEnd: dateCol(end), paidOn: dateCol(paidOn) };
    const p = await this.prisma.offlinePayment.upsert({
      where: { studentId_month: { studentId: d.studentId, month: monthKey } },
      // Guruhdan chiqqan o'quvchining eski to'lovini tahrirlash ham mumkin: unda create ishlamaydi (existing bor)
      create: { studentId: d.studentId, groupId: s.group?.id ?? null, month: monthKey, amountUzs, note: d.note, markedById: actorId, ...period },
      update: { amountUzs, note: d.note, markedById: actorId, ...period },
    });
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
    if (!existing) {
      const whole = start === bounds.start && end === bounds.end;
      const what = whole ? `${monthLabel(monthKey)} oyi` : `${periodLabel(start, end)} davri`;
      const text = `✅ <b>${esc(fullName(s.user))}</b>ning ${what} uchun to'lovi qabul qilindi${amountUzs ? ` (${formatSum(amountUzs)} so'm)` : ""}. Rahmat!`;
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
    if (!s) throw new NotFoundException("O'quvchi topilmadi");
    const startedOn = s.startedOn ? ymdOf(s.startedOn) : null;
    const cov = coverage(s.offlinePayments, tashkentToday(), startedOn);
    const fee = s.group ? effectiveFee(s.group.monthlyFeeUzs, await defaultMonthlyFee(this.prisma)) : null;
    return {
      name: fullName(s.user),
      approvedParents: s.parents.length,
      coveredUntil: cov.coveredUntil,
      nextPeriodStart: cov.nextPeriodStart,
      startedOn,
      feeUzs: fee,
      hasGroup: !!s.group,
    };
  }

  /** «To'landi» belgisini olib tashlash: summa, izoh va kim belgilagani Korzinkada 30 kun saqlanadi */
  async unmark(actorId: string, studentId: string, month: string) {
    this.checkMonth(month);
    const p = await this.prisma.offlinePayment.findUnique({
      where: { studentId_month: { studentId, month } },
      select: { id: true, amountUzs: true, student: { select: { user: { select: { firstName: true, lastName: true } } } } },
    });
    if (!p) throw new NotFoundException("To'lov belgisi topilmadi");
    const title = `${fullName(p.student.user)} — ${month} to'lovi${p.amountUzs ? ` (${formatSum(p.amountUzs)} so'm)` : ""}`;
    await this.trash.remove({ kind: "OFFLINE_PAYMENT", id: p.id, title, actorId });
    await this.prisma.auditLog.create({
      data: { actorId, action: "offline.unpaid", entity: "StudentProfile", entityId: studentId, meta: { month, amountUzs: p.amountUzs } },
    });
    return { ok: true };
  }

  /** Qarzdorlarning ota-onalariga (va o'ziga) bot orqali eslatma */
  async remind(actorId: string, groupId: string, month: string) {
    const l = await this.ledger(groupId, month);
    if (l.lastReminderAt && Date.now() - new Date(l.lastReminderAt).getTime() < REMIND_COOLDOWN_MS)
      throw new ConflictException("Bu oy uchun eslatma yaqinda yuborilgan. Ertaga qayta yuborish mumkin.");
    const debtorIds = l.rows.filter((r) => !r.paid).map((r) => r.studentId);
    if (!debtorIds.length) throw new ConflictException("Qarzdor yo'q");
    const debtors = await this.prisma.studentProfile.findMany({ where: { id: { in: debtorIds }, groupId }, select: studentSelect });
    const rowOf = new Map(l.rows.map((r) => [r.studentId, r]));
    // Ustoz kiritgan karta bo'lsa, eslatmada ko'rsatamiz: kartaga o'tkazib to'lash mumkin
    const cardRow = await this.prisma.appSetting.findUnique({ where: { key: "billing" } });
    const c = cardRow?.value as { number?: string; holder?: string } | undefined;
    const card =
      c?.number && c.holder ? `\n💳 Kartaga: <code>${formatCard(c.number)}</code> (${esc(c.holder)}). O'tkazgandan keyin chekni ustozga ko'rsating.` : "";
    const fee = l.group.monthlyFeeUzs ? ` (${formatSum(l.group.monthlyFeeUzs)} so'm)` : "";
    let messages = 0;
    for (const s of debtors) {
      const name = esc(fullName(s.user));
      // Oxirgi to'langan davr tugagan bo'lsa, aynan shuni yozamiz ("05.12 da tugagan"); hech to'lamagan bo'lsa, oy nomi
      const cov = rowOf.get(s.id)?.coveredUntil;
      for (const p of s.parents) {
        await this.notify.send(
          p.parent.telegramId,
          cov
            ? `🔔 Assalomu alaykum! Farzandingiz <b>${name}</b>ning to'lov muddati ${shortDate(cov)} da tugagan${fee}. Iltimos, to'lovni amalga oshiring.${card}`
            : `🔔 Assalomu alaykum! Farzandingiz <b>${name}</b>ning ${monthLabel(month)} oyi uchun to'lovi${fee} hali qabul qilinmagan. Iltimos, to'lovni amalga oshiring.${card}`,
        );
        messages++;
      }
      await this.notify.send(
        s.user.telegramId,
        cov
          ? `🔔 To'lov muddatingiz ${shortDate(cov)} da tugagan${fee}. Iltimos, keyingi darsda${card ? " yoki kartaga" : ""} to'lovni amalga oshiring.${card}`
          : `🔔 ${monthLabel(month)} oyi uchun to'lov${fee} hali qabul qilinmagan. Iltimos, keyingi darsda${card ? " yoki kartaga" : ""} to'lovni amalga oshiring.${card}`,
      );
      messages++;
      // Qarzdor bilan ishlash tarixiga: kimga yuborildi
      await this.prisma.paymentFollowUp.create({
        data: {
          studentId: s.id,
          month,
          kind: "BOT",
          note: s.parents.length ? `Ota-onaga (${s.parents.length}) va o'quvchiga eslatma yuborildi` : "O'quvchiga eslatma yuborildi (ota-ona ulanmagan)",
          createdById: actorId,
        },
      });
    }
    await this.prisma.auditLog.create({
      data: { actorId, action: "offline.remind", entity: "Group", entityId: `${groupId}:${month}`, meta: { students: debtors.length, messages } },
    });
    return { students: debtors.length, messages };
  }

  /** O'quvchining o'zi uchun: oxirgi 3 oy */
  async mine(userId: string): Promise<MyOfflineBilling | null> {
    const s = await this.prisma.studentProfile.findUnique({
      where: { userId },
      select: { id: true, startedOn: true, createdAt: true, group: { select: { name: true, isActive: true, monthlyFeeUzs: true } } },
    });
    if (!s?.group?.isActive) return null;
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
    return {
      groupName: s.group.name,
      monthlyFeeUzs: effectiveFee(s.group.monthlyFeeUzs, await defaultMonthlyFee(this.prisma)),
      months: shown.map((m) => {
        const p = pickPayment(paid, m);
        return { month: m, paid: !!p, amountUzs: p?.amountUzs ?? null };
      }),
    };
  }
}
