import { Prisma } from "@onatili/db";
import {
  AI_PROVIDERS,
  spentFromBalances,
  usageCost,
  type AiDay,
  type AiFinance,
  type AiModelRow,
  type AiProvider,
  type AiProviderView,
  type FinanceSettings,
  type ModelPrice,
} from "@onatili/shared";
import { deepseekBalance } from "../ai/deepseek";
import type { Env } from "../config/env";
import type { PrismaService } from "../prisma/prisma.service";
import { pricesOf, usdRate } from "./finance-settings";

const DAY = 86_400_000;
const TZ = 5 * 3600_000;
const tkDay = (d: Date) => new Date(d.getTime() + TZ).toISOString().slice(0, 10);

interface UsageRow {
  provider: string;
  model: string;
  day: string;
  requests: number;
  input: number;
  cached: number;
  output: number;
}

/** Kunlik sarf (Toshkent kuni bo'yicha) provayder va model kesimida */
export async function usageRows(prisma: PrismaService, since: Date): Promise<UsageRow[]> {
  const rows = await prisma.$queryRaw<{ provider: string; model: string; day: string; requests: bigint; input: bigint; cached: bigint; output: bigint }[]>(
    Prisma.sql`SELECT provider, model, to_char("createdAt" + interval '5 hours', 'YYYY-MM-DD') AS day, count(*) AS requests,
      sum("inputTokens") AS input, sum("cachedTokens") AS cached, sum("outputTokens") AS output
      FROM "AiUsage" WHERE "createdAt" >= ${since} GROUP BY 1, 2, 3`,
  );
  return rows.map((r) => ({ ...r, requests: Number(r.requests), input: Number(r.input), cached: Number(r.cached), output: Number(r.output) }));
}

export const rowCost = (r: UsageRow, prices: Record<string, ModelPrice>) =>
  usageCost({ inputTokens: r.input, cachedTokens: r.cached, outputTokens: r.output }, prices[r.model]);

let liveCache: { usd: number | null; at: number } | null = null;
async function deepseekLive(key: string | undefined) {
  if (!key) return null;
  if (liveCache && Date.now() - liveCache.at < 5 * 60_000) return liveCache.usd;
  const usd = await deepseekBalance(key).catch(() => null);
  liveCache = { usd, at: Date.now() };
  return usd;
}

/** Ustoz kiritgan qoldiq + keyingi to'ldirishlar − keyingi taxminiy sarf */
async function estimate(prisma: PrismaService, p: AiProvider, s: FinanceSettings, rate: number | null, rows: UsageRow[], prices: Record<string, ModelPrice>) {
  const anchor = s.balances?.[p];
  if (!anchor) return null;
  const at = new Date(anchor.at);
  const tops = await prisma.expense.findMany({ where: { category: "AI", provider: p, createdAt: { gt: at } }, select: { amount: true, currency: true } });
  const topped = tops.reduce((sum, t) => sum + (t.currency === "USD" ? t.amount : rate ? t.amount / rate : 0), 0);
  const fromDay = tkDay(at);
  // Qoldiq kiritilgan kun to'liq sanaladi: kun ichidagi vaqtni ajratib bo'lmaydi (biroz ehtiyotkor baho)
  const spent = rows.filter((r) => r.provider === p && r.day >= fromDay).reduce((sum, r) => sum + (rowCost(r, prices) ?? 0), 0);
  return Math.max(0, anchor.usd + topped - spent);
}

function configured(env: Env, p: AiProvider) {
  if (p === "openai") return !!env.OPENAI_API_KEY;
  if (p === "deepseek") return !!env.DEEPSEEK_API_KEY;
  return !!env.GEMINI_API_KEY;
}

/** 30 kun: kunlik sarf provayder kesimida */
function dailyCost(rows: UsageRow[], prices: Record<string, ModelPrice>, now: number): AiDay[] {
  return Array.from({ length: 30 }, (_, i) => {
    const day = tkDay(new Date(now - (29 - i) * DAY));
    const rs = rows.filter((r) => r.day === day);
    const usd: AiDay["usd"] = {};
    for (const r of rs) usd[r.provider as AiProvider] = (usd[r.provider as AiProvider] ?? 0) + (rowCost(r, prices) ?? 0);
    return { day, usd, requests: rs.reduce((sum, r) => sum + r.requests, 0) };
  });
}

/** Model bo'yicha jami (narx noma'lum bo'lsa usd: null) */
function modelRows(rows: UsageRow[], prices: Record<string, ModelPrice>): AiModelRow[] {
  const byModel = new Map<string, AiModelRow>();
  for (const r of rows) {
    const k = `${r.provider}/${r.model}`;
    const m = byModel.get(k) ?? {
      provider: r.provider as AiProvider,
      model: r.model,
      requests: 0,
      inputTokens: 0,
      cachedTokens: 0,
      outputTokens: 0,
      usd: 0,
      price: prices[r.model] ?? null,
    };
    m.requests += r.requests;
    m.inputTokens += r.input;
    m.cachedTokens += r.cached;
    m.outputTokens += r.output;
    const c = rowCost(r, prices);
    m.usd = c === null || m.usd === null ? null : m.usd + c;
    byModel.set(k, m);
  }
  return [...byModel.values()].sort((a, b) => (b.usd ?? 0) - (a.usd ?? 0));
}

function providerView(
  p: AiProvider,
  isConfigured: boolean,
  balance: number | null,
  s: FinanceSettings,
  cost: { today: number | null; last7: number | null; last30: number | null },
  extra: { real30: number | null; requests30: number },
): AiProviderView {
  return {
    provider: p,
    configured: isConfigured,
    balance,
    balanceSource: balance === null ? null : p === "deepseek" ? "live" : "estimate",
    balanceAt: p === "deepseek" ? (balance === null ? null : new Date().toISOString()) : (s.balances?.[p]?.at ?? null),
    ...cost,
    ...extra,
    daysLeft: balance !== null && cost.last7 ? Math.floor(balance / (cost.last7 / 7)) : null,
  };
}

export async function aiFinance(prisma: PrismaService, env: Env, s: FinanceSettings): Promise<AiFinance> {
  const prices = pricesOf(s);
  const now = Date.now();
  const since = new Date(now - 30 * DAY);
  const [rows, first, snaps, { rate }, live] = await Promise.all([
    usageRows(prisma, new Date(now - 90 * DAY)),
    prisma.aiUsage.findFirst({ orderBy: { createdAt: "asc" }, select: { createdAt: true } }),
    prisma.aiBalance.findMany({ where: { provider: "deepseek", createdAt: { gte: since } }, orderBy: { createdAt: "asc" }, select: { usd: true } }),
    usdRate(s),
    deepseekLive(env.DEEPSEEK_API_KEY),
  ]);
  const today = tkDay(new Date(now));
  const d7 = tkDay(new Date(now - 6 * DAY));
  const d30 = tkDay(new Date(now - 29 * DAY));
  const sumCost = (p: AiProvider, from: string) => {
    const rs = rows.filter((r) => r.provider === p && r.day >= from);
    if (rs.some((r) => rowCost(r, prices) === null)) return null;
    return rs.reduce((sum, r) => sum + (rowCost(r, prices) ?? 0), 0);
  };

  const providers: AiProviderView[] = [];
  for (const p of AI_PROVIDERS) {
    const balance = p === "deepseek" ? live : await estimate(prisma, p, s, rate, rows, prices);
    providers.push(
      providerView(
        p,
        configured(env, p),
        balance,
        s,
        { today: sumCost(p, today), last7: sumCost(p, d7), last30: sumCost(p, d30) },
        {
          real30: p === "deepseek" && live !== null ? spentFromBalances([...snaps.map((x) => x.usd), live]) : null,
          requests30: rows.filter((r) => r.provider === p && r.day >= d30).reduce((sum, r) => sum + r.requests, 0),
        },
      ),
    );
  }

  return {
    providers,
    days: dailyCost(rows, prices, now),
    models: modelRows(
      rows.filter((x) => x.day >= d30),
      prices,
    ),
    settings: { prices, usdRate: s.usdRate ?? null, balances: s.balances ?? {} },
    trackingSince: first?.createdAt.toISOString() ?? null,
  };
}
