import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Post,
  Query,
  ServiceUnavailableException,
} from "@nestjs/common";
import {
  addMonths,
  type DateRange,
  daysBetween,
  FOLLOW_UP_LABELS,
  inRange,
  isWholeMonths,
  monthBounds,
  moneyDay,
  monthOfYmd,
  rangeIncome,
  rangeMonths,
  rangeTitle,
  tashkentToday,
  type DebtorRow,
  type FollowUpKindName,
  leftLine,
  otherMonthsLine,
  type PaymentInsights,
} from "@onatili/shared";
import { z } from "zod";
import { deepseekText } from "../ai/deepseek";
import { openaiText } from "../ai/openai";
import { CurrentUser, type JwtUser, Perm } from "../auth/decorators";
import { ENV, type Env } from "../config/env";
import { PrismaService } from "../prisma/prisma.service";
import { defaultMonthlyFee, effectiveFee } from "../billing/fee";
import { sentChatReceipt } from "../billing/chat-receipt-link";
import { loadMoney } from "../billing/month-income";
import { payStateOf, payStateSelect, studentFee, studyingIn } from "../billing/offline-state";
import { debtOf, isPartial, offlineTotals } from "./offline-totals";
import { endOfMonth, expectedIn, historyMonths, loadHistory, paidShare } from "./insights-history";
import { loadOnline, nextMonthOnline } from "./insights-online";
import { parseRange, rangeDates, type RangeQuery } from "./stats-range";
import { parse } from "./zod";

const DAY = 86_400_000;
const name = (u: { firstName: string; lastName: string | null }) => [u.firstName, u.lastName].filter(Boolean).join(" ");

const followUpInput = z.object({
  studentId: z.string().min(1),
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  kind: z.enum(["CALL", "MESSAGE", "PROMISE", "REASON"]),
  note: z.string().trim().max(500).nullish(),
  promisedAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullish(),
});

/**
 * To'lovlar tahlili (faqat ega): tanlangan davrda kim to'lashi kerak edi, qancha tushdi, prognoz, kim to'lamayapti va
 * ular bilan qanday ishlanganini (qo'ng'iroq, va'da, sabab, bot eslatmasi). AI xulosa: DeepSeek, ismlarsiz.
 */
@Perm("PAYMENTS")
@Controller("admin")
export class PaymentInsightsController {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @Get("stats/payments") async get(@Query() q: RangeQuery) {
    return this.build(await parseRange(this.prisma, q));
  }

  /** AI xulosa: raqamlar va qarzdorlar ro'yxati (ismlar o'rnida S1, S2...) asosida ustoz uchun qisqa hisobot */
  @Post("stats/payments/ai") @HttpCode(200) async ai(@Query() q: RangeQuery) {
    if (!this.env.OPENAI_API_KEY && !this.env.DEEPSEEK_API_KEY) throw new ServiceUnavailableException("AI sozlanmagan");
    const d = await this.build(await parseRange(this.prisma, q));
    const alias = new Map<string, string>();
    const debtors = d.debtors.slice(0, 40).map((x, i) => {
      alias.set(`S${i + 1}`, x.name);
      return {
        id: `S${i + 1}`,
        turi: x.kind === "OFFLINE" ? `offline (${x.where ?? "guruh"})` : `online (${x.where ?? "obuna"})`,
        summa: x.amountUzs,
        kechikish: x.kind === "OFFLINE" ? `toʻlov kunidan beri ${x.overdue.days} kun` : `obuna tugaganiga ${x.overdue.days} kun`,
        davrda_darsga_keldi: x.attended,
        ilovada_faol_emas_kun: x.idleDays,
        ota_ona_bor: Boolean(x.parent),
        chek_kutilmoqda: x.pendingReceipt,
        ishlangan: x.followUps.map((f) => `${FOLLOW_UP_LABELS[f.kind]}${f.promisedAt ? ` (${f.promisedAt} gacha)` : ""}${f.note ? `: ${f.note}` : ""}`),
      };
    });
    const facts = {
      davr: rangeTitle(d.range, tashkentToday()),
      ...(d.forecast ? { oyning_kuni: `${d.day}/${d.daysInMonth}` } : {}),
      kutilgan_summa_malum: d.whole,
      offline: d.offline,
      online: d.online,
      jami: d.total,
      guruhda_yoqlar_puli: leftLine(d.income) ?? "yoʻq",
      boshqa_oylar_puli: otherMonthsLine(d.income, "Bu davrda") ?? "yoʻq",
      prognoz: d.forecast ?? "yoʻq",
      oylar: d.history,
      qisman_tolaganlar: d.partials.map((x) => ({ guruh: x.where, qolgani: x.amountUzs, kun: x.overdue.days })),
      qarzdorlar: debtors,
    };
    const system = `Siz oʻquv markazi ustoziga moliyaviy yordamchisiz. Faqat berilgan raqamlarga tayaning, oʻylab topmang.
jami.collectedUzs — shu davr oylari UCHUN toʻlangan pul. boshqa_oylar_puli shu davrda olingan, lekin boshqa oylarniki: uni jamiga qoʻshmang, aytsangiz alohida ayting. kutilgan_summa_malum false boʻlsa kutilgan summa va foiz haqida yozmang.
Javob oʻzbek tilida (lotin), qisqa va aniq, oddiy soʻzlar bilan. Tuzilishi:
1. **Umumiy holat** — 2–3 gap: kutilgan va shu davr uchun toʻlangan summa, foiz; oyning_kuni berilgan boʻlsa uni hisobga olib baho bering.
2. **Prognoz** — (prognoz "yoʻq" boʻlsa bu bandni yozmang) oy oxirigacha taxminan qancha tushadi va nimaga asoslanib.
3. **Birinchi navbatda bogʻlanish kerak** — 3–6 ta oʻquvchi (id bilan, masalan S3), har biriga bir qator: nima uchun (necha oy qarz, darsga kelyaptimi, ota-ona bilan gaplashilganmi) va nima qilish (ota-onaga qoʻngʻiroq, eslatma, vaʼda muddatini soʻrash).
4. **Tavsiya** — 2–3 ta amaliy maslahat (masalan, toʻlov kunini belgilash, ota-onalarga oy boshida eslatma).
Markdown: faqat **qalin** va roʻyxat. 1200 belgidan oshmasin.`;
    const user = JSON.stringify(facts);
    // GPT bor bo'lsa u (DeepSeek 2026-12-12 dan o'chiq), yo'q bo'lsa DeepSeek
    const text = this.env.OPENAI_API_KEY
      ? await openaiText({ apiKey: this.env.OPENAI_API_KEY, model: this.env.OPENAI_MODEL, effort: "low" }, system, user)
      : await deepseekText({ apiKey: this.env.DEEPSEEK_API_KEY ?? "", model: this.env.DEEPSEEK_MODEL, system, user });
    // S1, S2 ... o'rniga ismlar (AI'ga ismlar yuborilmaydi)
    return { text: text.replace(/\bS(\d{1,2})\b/g, (m) => alias.get(m) ?? m), generatedAt: new Date().toISOString() };
  }

  @Post("payment-followups") async addFollowUp(@CurrentUser() u: JwtUser, @Body() b: unknown) {
    const d = parse(followUpInput, b);
    if (d.kind === "PROMISE" && !d.promisedAt) throw new BadRequestException("Vaʼda qilingan sanani tanlang");
    const sp = await this.prisma.studentProfile.count({ where: { id: d.studentId } });
    if (!sp) throw new NotFoundException("Oʻquvchi topilmadi");
    const f = await this.prisma.paymentFollowUp.create({
      data: {
        studentId: d.studentId,
        month: d.month,
        kind: d.kind,
        note: d.note || null,
        promisedAt: d.promisedAt ? new Date(`${d.promisedAt}T00:00:00Z`) : null,
        createdById: u.sub,
      },
    });
    return { id: f.id };
  }

  @Delete("payment-followups/:id") async removeFollowUp(@Param("id") id: string) {
    const { count } = await this.prisma.paymentFollowUp.deleteMany({ where: { id, kind: { not: "BOT" } } });
    if (!count) throw new NotFoundException("Yozuv topilmadi");
    return { ok: true };
  }

  private async build(range: DateRange): Promise<PaymentInsights> {
    const p = this.prisma;
    const now = new Date();
    const today = tashkentToday();
    const month = monthOfYmd(range.to);
    const months = rangeMonths(range);
    const whole = isWholeMonths(range, today);
    // Prognoz, «oyning nechanchi kuni» faqat bitta to'liq oyda ma'noli
    const oneMonth = whole && months.length === 1;
    const isCurrent = oneMonth && range.to === today;

    // ---------- offline ----------
    const groups = await p.group.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true, monthlyFeeUzs: true } });
    const offStudents = await p.studentProfile.findMany({
      where: studyingIn(range, today),
      select: {
        id: true,
        groupId: true,
        createdAt: true,
        ...payStateSelect,
        user: { select: { id: true, firstName: true, lastName: true, phone: true } },
        parents: { where: { status: "APPROVED" }, take: 1, select: { phone: true, parent: { select: { firstName: true, lastName: true, phone: true } } } },
      },
    });
    const offPays = await p.offlinePayment.findMany({
      where: { studentId: { in: offStudents.map((s) => s.id) }, month: { in: [...months, ...historyMonths(range)] } },
      select: { studentId: true, month: true, amountUzs: true },
    });
    const paid = new Set(offPays.map((x) => `${x.studentId} ${x.month}`));
    const attendance = await p.attendance.groupBy({
      by: ["studentId"],
      where: {
        studentId: { in: offStudents.map((s) => s.id) },
        date: rangeDates(range),
        status: { in: ["PRESENT", "LATE"] },
      },
      _count: true,
    });
    const came = new Map(attendance.map((a) => [a.studentId, a._count]));
    // Guruhga alohida narx yozilmagan bo'lsa: Tariflardagi umumiy oylik narx
    const defaultFee = await defaultMonthlyFee(p);
    for (const g of groups) g.monthlyFeeUzs = effectiveFee(g.monthlyFeeUzs, defaultFee);
    const groupFee = new Map(groups.map((g) => [g.id, g.monthlyFeeUzs]));
    const ref = range.to;
    // Har o'quvchining holati va narxi: To'lovlar, Statistika va Yordamchi bilan bir xil qoida (payStateOf)
    const offRows = offStudents.map((s) => {
      const feeUzs = studentFee(s.feeUzs, groupFee.get(s.groupId ?? ""), defaultFee);
      const pay = payStateOf(s, feeUzs, ref);
      return { ...s, fee: feeUzs, pay, since: monthOfYmd(pay.startedOn ?? tashkentToday(s.createdAt.getTime())) };
    });
    // Pul yig'indisi (guruh + obuna + esse): To'lovlar va Statistika bilan bir xil hisob. Tarix oylari uchun kengroq o'qiladi
    const money = await loadMoney(p, { from: [`${historyMonths(range)[0] ?? month}-01`, range.from].sort()[0] ?? range.from, to: range.to });
    const income = rangeIncome(range, money.groups, money.app);
    const off = offlineTotals(groups, offRows, {
      expected: (rows) => (whole ? months.reduce((t, m) => t + expectedIn(rows, paid, m), 0) : 0),
      collected: money.groups.filter((x) => inRange(moneyDay(x.month, x.receivedOn), range)),
      noAmount: offPays.filter((x) => x.amountUzs === 0 && months.includes(x.month)),
    });

    // ---------- online ----------
    const offUserIds = new Set(offStudents.map((s) => s.user.id));
    // Joriy oyda oy oxirigacha tugaydigan obunalar ham kutiladi
    const subRange = whole ? { from: range.from, to: monthBounds(month).end } : range;
    const { online, lapsed, renewedUsers, pendingUsers } = await loadOnline(p, subRange, offUserIds, income.onlineUzs);

    // ---------- qarzdorlar ----------
    const botReceipts = await p.studentProfile.findMany({ where: sentChatReceipt, select: { id: true } });
    const sent = new Set(botReceipts.map((s) => s.id));
    const offDebtors = offRows.filter((s) => s.pay.state === "DEBTOR");
    const offPartials = offRows.filter((s) => isPartial(s) && s.pay.restUzs > 0);
    const studentIds = [
      ...offDebtors.map((s) => s.id),
      ...offPartials.map((s) => s.id),
      ...lapsed.map((s) => s.user.student?.id).filter((x): x is string => Boolean(x)),
    ];
    const followUps = await p.paymentFollowUp.findMany({
      where: { studentId: { in: studentIds }, month: { in: months } },
      orderBy: { createdAt: "desc" },
      select: { id: true, studentId: true, kind: true, note: true, promisedAt: true, createdAt: true, createdBy: { select: { firstName: true } } },
    });
    const fuOf = (id: string) =>
      followUps
        .filter((f) => f.studentId === id)
        .map((f) => ({
          id: f.id,
          kind: f.kind as FollowUpKindName,
          note: f.note,
          promisedAt: f.promisedAt?.toISOString().slice(0, 10) ?? null,
          by: f.createdBy?.firstName ?? null,
          createdAt: f.createdAt.toISOString(),
        }));
    const lastSeen = await this.lastActivity(lapsed.map((s) => s.userId));
    const parentOf = (ps: { phone: string | null; parent: { firstName: string; lastName: string | null; phone: string | null } }[] | undefined) =>
      ps?.[0] ? { name: name(ps[0].parent), phone: ps[0].phone ?? ps[0].parent.phone } : null;

    const offlineRow = (s: (typeof offRows)[number], days: number): DebtorRow => ({
      studentId: s.id,
      userId: s.user.id,
      name: name(s.user),
      phone: s.user.phone,
      kind: "OFFLINE",
      where: groups.find((g) => g.id === s.groupId)?.name ?? null,
      amountUzs: debtOf(s),
      overdue: { days },
      attended: came.get(s.id) ?? 0,
      idleDays: null,
      parent: parentOf(s.parents),
      pendingReceipt: pendingUsers.has(s.user.id) || sent.has(s.id),
      followUps: fuOf(s.id),
    });
    // Qisman to'laganda: birinchi qolgan oy boshlanganidan beri o'tgan kun
    const partials = offPartials
      .map((s) => offlineRow(s, Math.max(0, daysBetween(s.pay.partials.find((x) => x.confirmed)?.start ?? ref, ref))))
      .sort((a, b) => b.amountUzs - a.amountUzs || a.name.localeCompare(b.name));
    const debtors: DebtorRow[] = [
      ...offDebtors.map((s) => offlineRow(s, s.pay.days)),
      ...lapsed.map((s) => ({
        studentId: s.user.student?.id ?? s.userId,
        userId: s.userId,
        name: name(s.user),
        phone: s.user.phone,
        kind: "ONLINE" as const,
        where: s.plan.name,
        amountUzs: s.plan.priceUzs,
        overdue: { days: Math.max(0, Math.floor((now.getTime() - s.endsAt.getTime()) / DAY)) },
        attended: null,
        idleDays: lastSeen.has(s.userId) ? Math.floor((now.getTime() - lastSeen.get(s.userId)!.getTime()) / DAY) : null,
        parent: parentOf(s.user.student?.parents),
        pendingReceipt: pendingUsers.has(s.userId),
        followUps: s.user.student ? fuOf(s.user.student.id) : [],
      })),
    ].sort((a: DebtorRow, b: DebtorRow) => b.overdue.days - a.overdue.days || b.amountUzs - a.amountUzs || a.name.localeCompare(b.name));

    // ---------- jami, tarix, prognoz ----------
    const expectedUzs = off.expectedUzs + online.expectedUzs;
    const essays = { count: income.essaysCount, collectedUzs: income.essaysUzs };
    // Rejadagi tushum (offline oylik + online obuna) va jami (esse bilan)
    const plannedCollectedUzs = off.collectedUzs + online.collectedUzs;
    // Davr oylari uchun to'langan pul; boshqa oylar uchun olingani qo'shilmaydi (income.otherMonths)
    const collectedUzs = income.totalUzs;
    const history = loadHistory(range, today, offRows, paid, money);
    const next = monthBounds(monthOfYmd(addMonths(`${month}-01`, 1)));
    const forecast = oneMonth
      ? {
          ...endOfMonth({
            isCurrent,
            collectedUzs,
            pendingUzs: online.pendingUzs,
            leftUzs: Math.max(0, off.expectedUzs - off.collectedUzs),
            rate: paidShare(history),
            feeMissing: off.feeMissing,
          }),
          nextMonthExpectedUzs:
            offRows.reduce((s, x) => s + (x.fee ?? 0), 0) +
            (await nextMonthOnline(p, { from: next.start, to: next.end }, (id) => offUserIds.has(id) || renewedUsers.has(id))),
        }
      : null;

    return {
      month,
      range,
      whole,
      day: Number(range.to.slice(8)),
      daysInMonth: Number(monthBounds(month).end.slice(8)),
      offline: off,
      online,
      essays,
      income,
      total: {
        expectedUzs,
        collectedUzs,
        plannedCollectedUzs,
        percent: whole && expectedUzs ? Math.min(100, Math.round((plannedCollectedUzs / expectedUzs) * 100)) : null,
        complete: off.feeMissing === 0,
      },
      forecast,
      history,
      debtors,
      partials,
    };
  }

  private async lastActivity(userIds: string[]) {
    if (!userIds.length) return new Map<string, Date>();
    const [l, a, e] = await Promise.all([
      this.prisma.lessonProgress.groupBy({ by: ["userId"], where: { userId: { in: userIds } }, _max: { updatedAt: true } }),
      this.prisma.attempt.groupBy({ by: ["userId"], where: { userId: { in: userIds } }, _max: { startedAt: true } }),
      // Ustoz kiritgan esse o'quvchining o'z faolligi emas
      this.prisma.essay.groupBy({ by: ["userId"], where: { userId: { in: userIds }, enteredById: null }, _max: { createdAt: true } }),
    ]);
    const m = new Map<string, Date>();
    const put = (id: string, d: Date | null) => d && (!m.has(id) || m.get(id)! < d) && m.set(id, d);
    l.forEach((x) => put(x.userId, x._max.updatedAt));
    a.forEach((x) => put(x.userId, x._max.startedAt));
    e.forEach((x) => put(x.userId, x._max.createdAt));
    return m;
  }
}
