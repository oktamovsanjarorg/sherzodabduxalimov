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
  daysBetween,
  FOLLOW_UP_LABELS,
  formatSum,
  monthLabel,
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
import { endedWithStudy, finishedSelect } from "../billing/finished";
import { referenceDate } from "../billing/offline-period";
import { loadIncome } from "../billing/month-income";
import { payStateOf, payStateSelect, studentFee, studyingWhere } from "../billing/offline-state";
import { debtOf, isPartial, offlineTotals } from "./offline-totals";
import { parse } from "./zod";

const TZ = 5 * 3600_000;
const DAY = 86_400_000;
const name = (u: { firstName: string; lastName: string | null }) => [u.firstName, u.lastName].filter(Boolean).join(" ");
const monthOf = (d: Date) => new Date(d.getTime() + TZ).toISOString().slice(0, 7);
const shiftMonth = (m: string, k: number) => {
  const [y, mo] = m.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1 + k, 1)).toISOString().slice(0, 7);
};
const monthStart = (m: string) => new Date(Date.parse(`${m}-01T00:00:00Z`) - TZ);
const monthDate = (m: string) => new Date(`${m}-01T00:00:00Z`);
const daysIn = (m: string) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).getUTCDate();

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
 * To'lovlar tahlili (faqat ega): shu oy kim to'lashi kerak edi, qancha tushdi, prognoz, kim to'lamayapti va
 * ular bilan qanday ishlanganini (qo'ng'iroq, va'da, sabab, bot eslatmasi). AI xulosa: DeepSeek, ismlarsiz.
 */
@Perm("PAYMENTS")
@Controller("admin")
export class PaymentInsightsController {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @Get("stats/payments") get(@Query("month") month?: string) {
    return this.build(this.month(month));
  }

  /** AI xulosa: raqamlar va qarzdorlar ro'yxati (ismlar o'rnida S1, S2...) asosida ustoz uchun qisqa hisobot */
  @Post("stats/payments/ai") @HttpCode(200) async ai(@Query("month") monthQ?: string) {
    if (!this.env.OPENAI_API_KEY && !this.env.DEEPSEEK_API_KEY) throw new ServiceUnavailableException("AI sozlanmagan");
    const d = await this.build(this.month(monthQ));
    const alias = new Map<string, string>();
    const debtors = d.debtors.slice(0, 40).map((x, i) => {
      alias.set(`S${i + 1}`, x.name);
      return {
        id: `S${i + 1}`,
        turi: x.kind === "OFFLINE" ? `offline (${x.where ?? "guruh"})` : `online (${x.where ?? "obuna"})`,
        summa: x.amountUzs,
        kechikish: x.kind === "OFFLINE" ? `toʻlov kunidan beri ${x.overdue.days} kun` : `obuna tugaganiga ${x.overdue.days} kun`,
        shu_oy_darsga_keldi: x.attended,
        ilovada_faol_emas_kun: x.idleDays,
        ota_ona_bor: Boolean(x.parent),
        chek_kutilmoqda: x.pendingReceipt,
        ishlangan: x.followUps.map((f) => `${FOLLOW_UP_LABELS[f.kind]}${f.promisedAt ? ` (${f.promisedAt} gacha)` : ""}${f.note ? `: ${f.note}` : ""}`),
      };
    });
    const facts = {
      oy: monthLabel(d.month),
      bugun: `${d.day}/${d.daysInMonth}-kun`,
      offline: d.offline,
      online: d.online,
      jami: d.total,
      guruhda_yoqlar_puli: leftLine(d.income) ?? "yoʻq",
      boshqa_oylar_puli: otherMonthsLine(d.income) ?? "yoʻq",
      prognoz: d.forecast,
      oxirgi_oylar: d.history,
      qisman_tolaganlar: d.partials.map((x) => ({ guruh: x.where, qolgani: x.amountUzs, kun: x.overdue.days })),
      qarzdorlar: debtors,
    };
    const system = `Siz oʻquv markazi ustoziga moliyaviy yordamchisiz. Faqat berilgan raqamlarga tayaning, oʻylab topmang.
jami.collectedUzs — shu oy UCHUN toʻlangan pul. boshqa_oylar_puli shu oyda olingan, lekin boshqa oylarniki: uni jamiga qoʻshmang, aytsangiz alohida ayting.
Javob oʻzbek tilida (lotin), qisqa va aniq, oddiy soʻzlar bilan. Tuzilishi:
1. **Umumiy holat** — 2–3 gap: kutilgan va shu oy uchun toʻlangan summa, foiz, oyning nechanchi kuni ekanini hisobga olib baho bering.
2. **Prognoz** — oy oxirigacha taxminan qancha tushadi va nimaga asoslanib.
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

  private month(m?: string) {
    const month = m || monthOf(new Date());
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new BadRequestException("Oy notoʻgʻri (YYYY-MM)");
    return month;
  }

  private async build(month: string): Promise<PaymentInsights> {
    const p = this.prisma;
    const now = new Date();
    const from = monthStart(month);
    const to = monthStart(shiftMonth(month, 1));
    const isCurrent = month === monthOf(now);
    const day = isCurrent ? new Date(now.getTime() + TZ).getUTCDate() : daysIn(month);
    const months6 = Array.from({ length: 6 }, (_, i) => shiftMonth(month, -i)); // shu oy va oldingi 5

    // ---------- offline ----------
    const groups = await p.group.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true, monthlyFeeUzs: true } });
    const offStudents = await p.studentProfile.findMany({
      where: studyingWhere(month),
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
      where: { studentId: { in: offStudents.map((s) => s.id) }, month: { in: [...months6, shiftMonth(month, -6)] } },
      select: { studentId: true, month: true, amountUzs: true },
    });
    const attendance = await p.attendance.groupBy({
      by: ["studentId"],
      where: {
        studentId: { in: offStudents.map((s) => s.id) },
        date: { gte: monthDate(month), lt: monthDate(shiftMonth(month, 1)) },
        status: { in: ["PRESENT", "LATE"] },
      },
      _count: true,
    });
    const came = new Map(attendance.map((a) => [a.studentId, a._count]));
    // Guruhga alohida narx yozilmagan bo'lsa: Tariflardagi umumiy oylik narx
    const defaultFee = await defaultMonthlyFee(p);
    for (const g of groups) g.monthlyFeeUzs = effectiveFee(g.monthlyFeeUzs, defaultFee);
    const groupFee = new Map(groups.map((g) => [g.id, g.monthlyFeeUzs]));
    const ref = referenceDate(month);
    // Har o'quvchining holati va narxi: To'lovlar, Statistika va Yordamchi bilan bir xil qoida (payStateOf)
    const offRows = offStudents.map((s) => {
      const feeUzs = studentFee(s.feeUzs, groupFee.get(s.groupId ?? ""), defaultFee);
      return { ...s, fee: feeUzs, pay: payStateOf(s, feeUzs, ref) };
    });
    const off = offlineTotals(groups, offRows, offPays, month);
    // Pul yig'indisi (guruh + obuna + esse): To'lovlar va Statistika bilan bir xil hisob. Oxirgi 3 oy tarix uchun
    const incomes = await loadIncome(
      p,
      [3, 2, 1, 0].map((k) => shiftMonth(month, -k)),
    );
    const income = incomes[3];

    // ---------- online ----------
    const offUserIds = new Set(offStudents.map((s) => s.user.id));
    const subs = await p.subscription.findMany({
      where: { status: { not: "CANCELLED" }, endsAt: { gte: from, lt: to }, user: { role: "STUDENT", isBlocked: false } },
      select: {
        id: true,
        userId: true,
        startsAt: true,
        endsAt: true,
        plan: { select: { name: true, priceUzs: true } },
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            phone: true,
            student: {
              select: {
                id: true,
                ...finishedSelect,
                parents: {
                  where: { status: "APPROVED" },
                  take: 1,
                  select: { phone: true, parent: { select: { firstName: true, lastName: true, phone: true } } },
                },
              },
            },
          },
        },
      },
      orderBy: { endsAt: "asc" },
    });
    const dueSubs = subs.filter((s) => !offUserIds.has(s.userId) && !endedWithStudy(s, s.user.student));
    const later = await p.subscription.findMany({
      where: { userId: { in: dueSubs.map((s) => s.userId) }, status: "ACTIVE", endsAt: { gte: to } },
      select: { userId: true, endsAt: true },
    });
    const renewedUsers = new Set(later.map((l) => l.userId));
    const lastPerUser = new Map<string, (typeof dueSubs)[number]>();
    for (const s of dueSubs) if (!lastPerUser.has(s.userId) || lastPerUser.get(s.userId)!.endsAt < s.endsAt) lastPerUser.set(s.userId, s);
    const due = [...lastPerUser.values()];
    const waiting = await p.payment.findMany({
      where: { status: "PENDING", OR: [{ planId: { not: null } }, { isGroupFee: true }] },
      select: { userId: true, amountUzs: true, isGroupFee: true },
    });
    const pendingUsers = new Set(waiting.map((x) => x.userId));
    // Guruh cheki faqat qarzdor yonidagi belgi uchun: puli offline qarz ichida, online kutilayotganga qo'shilmaydi
    const pending = waiting.filter((x) => !x.isGroupFee);
    const lapsed = due.filter((s) => !renewedUsers.has(s.userId) && s.endsAt < now);
    const online = {
      due: due.length,
      renewed: due.filter((s) => renewedUsers.has(s.userId)).length,
      lapsed: lapsed.length,
      expectedUzs: due.reduce((s, x) => s + x.plan.priceUzs, 0),
      collectedUzs: income.onlineUzs,
      pendingReceipts: pending.length,
      pendingUzs: pending.reduce((s, x) => s + x.amountUzs, 0),
    };

    // ---------- qarzdorlar ----------
    const offDebtors = offRows.filter((s) => s.pay.state === "DEBTOR");
    const offPartials = offRows.filter((s) => isPartial(s) && s.pay.restUzs > 0);
    const studentIds = [
      ...offDebtors.map((s) => s.id),
      ...offPartials.map((s) => s.id),
      ...lapsed.map((s) => s.user.student?.id).filter((x): x is string => Boolean(x)),
    ];
    const followUps = await p.paymentFollowUp.findMany({
      where: { studentId: { in: studentIds }, month },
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
      pendingReceipt: pendingUsers.has(s.user.id),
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
    // Shu oy uchun to'langan pul; boshqa oylar uchun olingani qo'shilmaydi (income.otherMonths)
    const collectedUzs = income.totalUzs;
    const history = [3, 2, 1].map((k) => {
      const m = shiftMonth(month, -k);
      const exp = offRows.filter((s) => (s.pay.startedOn?.slice(0, 7) ?? monthOf(s.createdAt)) <= m).reduce((sum, s) => sum + (s.fee ?? 0), 0);
      const got = offPays.filter((x) => x.month === m).reduce((sum, x) => sum + x.amountUzs, 0);
      return { month: m, expectedUzs: exp, collectedUzs: incomes[3 - k].groupsUzs, left: incomes[3 - k].left, got };
    });
    const withData = history.filter((h) => h.expectedUzs > 0);
    const rate = withData.length ? Math.min(1, withData.reduce((s, h) => s + h.got, 0) / withData.reduce((s, h) => s + h.expectedUzs, 0)) : null;
    const offlineLeft = Math.max(0, off.expectedUzs - off.collectedUzs);
    const usedRate = rate ?? 0.8;
    const endOfMonthUzs = isCurrent ? Math.round(collectedUzs + online.pendingUzs + offlineLeft * usedRate) : collectedUzs;
    const basis = isCurrent
      ? `Shu oy uchun toʻlangan ${formatSum(collectedUzs)} soʻm + kutilayotgan cheklar ${formatSum(online.pendingUzs)} soʻm + guruhlar qarzining ${Math.round(usedRate * 100)}% i (${rate === null ? "taxminiy ulush: oldingi oylar maʼlumoti yoʻq" : "oxirgi 3 oyda shuncha undirilgan"})`
      : "Oʻtgan oy: shu oy uchun toʻlangan summa";
    const basisFull = off.feeMissing ? `${basis}. Diqqat: ${off.feeMissing} oʻquvchining guruhida oylik summa kiritilmagan — ular hisobga olinmadi` : basis;
    const nextFrom = to;
    const nextTo = monthStart(shiftMonth(month, 2));
    const nextOnline = await p.subscription.findMany({
      where: { status: "ACTIVE", endsAt: { gte: nextFrom, lt: nextTo }, user: { role: "STUDENT", isBlocked: false } },
      select: { userId: true, plan: { select: { priceUzs: true } } },
    });
    const nextMonthExpectedUzs =
      offRows.reduce((s, x) => s + (x.fee ?? 0), 0) +
      nextOnline.filter((x) => !offUserIds.has(x.userId) && !renewedUsers.has(x.userId)).reduce((s, x) => s + x.plan.priceUzs, 0);

    return {
      month,
      day,
      daysInMonth: daysIn(month),
      offline: off,
      online,
      essays,
      income,
      total: {
        expectedUzs,
        collectedUzs,
        plannedCollectedUzs,
        percent: expectedUzs ? Math.min(100, Math.round((plannedCollectedUzs / expectedUzs) * 100)) : null,
        complete: off.feeMissing === 0,
      },
      forecast: { endOfMonthUzs, basis: basisFull, nextMonthExpectedUzs },
      history: history.map(({ got: _got, ...h }) => h),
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
