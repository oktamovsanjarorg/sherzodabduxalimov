import { Inject, Injectable, NotFoundException, type OnModuleInit } from "@nestjs/common";
import type { ExpenseInput, ExpenseRow, FinanceMonth, FinanceSettings, FinanceSummary } from "@onatili/shared";
import { setAiUsageSink } from "../ai/usage";
import { ENV, type Env } from "../config/env";
import { PrismaService } from "../prisma/prisma.service";
import { aiFinance, rowCost, usageRows } from "./ai-finance";
import { loadFinanceSettings, pricesOf, saveFinanceSettings, usdRate } from "./finance-settings";

const TZ = 5 * 3600_000;
const monthOf = (d: Date) => new Date(d.getTime() + TZ).toISOString().slice(0, 7);
export const shiftMonth = (m: string, k: number) => {
  const [y, mo] = m.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1 + k, 1)).toISOString().slice(0, 7);
};
const monthStart = (m: string) => new Date(Date.parse(`${m}-01T00:00:00Z`) - TZ);
/** Expense.date (@db.Date) uchun oy chegarasi */
const dateOf = (m: string) => new Date(`${m}-01T00:00:00Z`);
const name = (u: { firstName: string; lastName: string | null } | null) => (u ? [u.firstName, u.lastName].filter(Boolean).join(" ") : null);

/** Hisob-kitob (faqat ega): kirim — o'quvchi to'lovlari, chiqim — ustoz kiritadi, AI — tokenlardan va hisob qoldig'idan */
@Injectable()
export class FinanceService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  onModuleInit() {
    // API jarayonida ham AI chaqiriladi (hisobotlar): sarf bazaga yoziladi
    setAiUsageSink((r) => this.prisma.aiUsage.create({ data: r }));
  }

  async summary(month: string): Promise<FinanceSummary> {
    const months = Array.from({ length: 6 }, (_, i) => shiftMonth(month, i - 5));
    const s = await loadFinanceSettings(this.prisma);
    const [pays, off, exps, { rate, source }, usage] = await Promise.all([
      this.prisma.payment.findMany({
        where: { status: "APPROVED", createdAt: { gte: monthStart(months[0]), lt: monthStart(shiftMonth(month, 1)) } },
        select: { amountUzs: true, createdAt: true, essayId: true },
      }),
      this.prisma.offlinePayment.groupBy({ by: ["month"], where: { month: { in: months } }, _sum: { amountUzs: true } }),
      this.prisma.expense.findMany({
        where: { date: { gte: dateOf(months[0]), lt: dateOf(shiftMonth(month, 1)) } },
        select: { date: true, amount: true, currency: true, category: true },
      }),
      usdRate(s),
      usageRows(this.prisma, monthStart(month)),
    ]);
    const uzs = (amount: number, currency: string) => (currency === "USD" ? (rate ? amount * rate : 0) : amount);
    const rows: FinanceMonth[] = months.map((m) => {
      const byCategory: FinanceMonth["byCategory"] = {};
      for (const e of exps.filter((x) => x.date.toISOString().slice(0, 7) === m)) {
        byCategory[e.category] = (byCategory[e.category] ?? 0) + Math.round(uzs(e.amount, e.currency));
      }
      return {
        month: m,
        online: pays.filter((x) => !x.essayId && monthOf(x.createdAt) === m).reduce((t, x) => t + x.amountUzs, 0),
        essays: pays.filter((x) => x.essayId && monthOf(x.createdAt) === m).reduce((t, x) => t + x.amountUzs, 0),
        offline: off.find((x) => x.month === m)?._sum.amountUzs ?? 0,
        expenses: Object.values(byCategory).reduce((t, v) => t + (v ?? 0), 0),
        byCategory,
      };
    });
    const prices = pricesOf(s);
    const aiUsd = usage.filter((r) => r.day.slice(0, 7) === month).reduce((t, r) => t + (rowCost(r, prices) ?? 0), 0);
    return { month, usdRate: rate, usdRateSource: source, months: rows, aiThisMonthUzs: rate ? Math.round(aiUsd * rate) : null };
  }

  async expenses(month: string): Promise<ExpenseRow[]> {
    const { rate } = await usdRate(await loadFinanceSettings(this.prisma));
    const list = await this.prisma.expense.findMany({
      where: { date: { gte: dateOf(month), lt: dateOf(shiftMonth(month, 1)) } },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      include: { createdBy: { select: { firstName: true, lastName: true } } },
    });
    return list.map((e) => ({
      id: e.id,
      date: e.date.toISOString().slice(0, 10),
      category: e.category,
      amount: e.amount,
      currency: e.currency === "USD" ? "USD" : "UZS",
      provider: (e.provider as ExpenseRow["provider"]) ?? null,
      note: e.note,
      amountUzs: Math.round(e.currency === "USD" ? (rate ? e.amount * rate : 0) : e.amount),
      author: name(e.createdBy),
    }));
  }

  private data(b: ExpenseInput) {
    return {
      date: new Date(`${b.date}T00:00:00Z`),
      category: b.category,
      amount: b.amount,
      currency: b.currency,
      provider: b.category === "AI" ? (b.provider ?? null) : null,
      note: b.note || null,
    };
  }

  async addExpense(userId: string, b: ExpenseInput) {
    await this.prisma.expense.create({ data: { ...this.data(b), createdById: userId } });
    return { ok: true };
  }

  async updateExpense(id: string, b: ExpenseInput) {
    const r = await this.prisma.expense.updateMany({ where: { id }, data: this.data(b) });
    if (!r.count) throw new NotFoundException("Chiqim topilmadi");
    return { ok: true };
  }

  async dropExpense(id: string) {
    const r = await this.prisma.expense.deleteMany({ where: { id } });
    if (!r.count) throw new NotFoundException("Chiqim topilmadi");
    return { ok: true };
  }

  async ai() {
    return aiFinance(this.prisma, this.env, await loadFinanceSettings(this.prisma));
  }

  async saveSettings(patch: FinanceSettings) {
    await saveFinanceSettings(this.prisma, patch);
    return this.ai();
  }
}
