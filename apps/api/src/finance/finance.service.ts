import { Inject, Injectable, type OnModuleInit } from "@nestjs/common";
import { type FinanceMonth, type FinanceSettings, type FinanceSummary, monthBounds, monthOfYmd } from "@onatili/shared";
import { setAiUsageSink } from "../ai/usage";
import { ENV, type Env } from "../config/env";
import { loadIncome } from "../billing/month-income";
import { PrismaService } from "../prisma/prisma.service";
import { aiFinance, rowCost, usageRows } from "./ai-finance";
import { loadExpenses } from "./expense-rows";
import { loadFinanceSettings, pricesOf, saveFinanceSettings, usdRate } from "./finance-settings";

const TZ = 5 * 3600_000;
export const shiftMonth = (m: string, k: number) => {
  const [y, mo] = m.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1 + k, 1)).toISOString().slice(0, 7);
};
const monthStart = (m: string) => new Date(Date.parse(`${m}-01T00:00:00Z`) - TZ);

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
    // Kirim: faqat esse tekshiruvi uchun to'lovlar (oylik to'lovlar «To'lovlar» bo'limida nazorat qilinadi)
    const [incomes, exps, { rate, source }, usage] = await Promise.all([
      loadIncome(this.prisma, months),
      loadExpenses(this.prisma, { from: `${months[0]}-01`, to: monthBounds(month).end }),
      usdRate(s),
      usageRows(this.prisma, monthStart(month)),
    ]);
    const rows: FinanceMonth[] = months.map((m, i) => {
      const byCategory: FinanceMonth["byCategory"] = {};
      for (const e of exps.filter((x) => monthOfYmd(x.date) === m)) {
        byCategory[e.category] = (byCategory[e.category] ?? 0) + e.amountUzs;
      }
      return {
        month: m,
        essays: incomes[i].essaysUzs,
        expenses: Object.values(byCategory).reduce((t, v) => t + (v ?? 0), 0),
        byCategory,
      };
    });
    const prices = pricesOf(s);
    const aiUsd = usage.filter((r) => r.day.slice(0, 7) === month).reduce((t, r) => t + (rowCost(r, prices) ?? 0), 0);
    return { month, usdRate: rate, usdRateSource: source, months: rows, aiThisMonthUzs: rate ? Math.round(aiUsd * rate) : null };
  }

  async ai() {
    return aiFinance(this.prisma, this.env, await loadFinanceSettings(this.prisma));
  }

  async saveSettings(patch: FinanceSettings) {
    await saveFinanceSettings(this.prisma, patch);
    return this.ai();
  }
}
