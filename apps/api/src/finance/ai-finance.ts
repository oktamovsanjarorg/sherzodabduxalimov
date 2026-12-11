import { Prisma, type PrismaClient } from "@onatili/db";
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
import { openaiDailyCosts } from "../ai/openai-costs";
import { openrouterBalance } from "../ai/openrouter";
import type { Env } from "../config/env";
import type { PrismaService } from "../prisma/prisma.service";
import { loadFinanceSettings, pricesOf, usdRate } from "./finance-settings";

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

/** Qoldiqni o'zi aytadigan provayderlar (5 daqiqalik kesh bilan) */
const LIVE = { deepseek: deepseekBalance, openrouter: openrouterBalance };
type LiveProvider = keyof typeof LIVE;
const isLive = (p: AiProvider): p is LiveProvider => p in LIVE;
const liveCache = new Map<LiveProvider, { usd: number | null; at: number }>();
async function liveBalance(p: LiveProvider, key: string | undefined) {
  if (!key) return null;
  const hit = liveCache.get(p);
  if (hit && Date.now() - hit.at < 5 * 60_000) return hit.usd;
  const usd = await LIVE[p](key).catch(() => null);
  liveCache.set(p, { usd, at: Date.now() });
  return usd;
}

type DayCost = Map<string, number | null>;

/** Provayderning kunlik sarfi: tokenlardan (narx noma'lum kunda null) yoki OpenAI'da admin kalit bo'lsa haqiqiy */
function costByDay(p: AiProvider, rows: UsageRow[], prices: Record<string, ModelPrice>, real: Map<string, number> | null): DayCost {
  if (p === "openai" && real) return new Map(real);
  const out: DayCost = new Map();
  for (const r of rows.filter((x) => x.provider === p)) {
    const c = rowCost(r, prices);
    const cur = out.get(r.day);
    out.set(r.day, c === null || cur === null ? null : (cur ?? 0) + c);
  }
  return out;
}

/** from kunidan buyon jami; narx noma'lum kun bo'lsa — null */
function sumFrom(m: DayCost, from: string): number | null {
  let t = 0;
  for (const [day, v] of m) {
    if (day < from) continue;
    if (v === null) return null;
    t += v;
  }
  return t;
}

/** Ustoz kiritgan qoldiq + keyingi to'ldirishlar − keyingi sarf (qoldiq kiritilgan kun to'liq sanaladi: ehtiyotkor baho) */
async function estimate(prisma: PrismaClient, p: AiProvider, s: FinanceSettings, rate: number | null, cost: DayCost) {
  const anchor = s.balances?.[p];
  if (!anchor) return null;
  const at = new Date(anchor.at);
  const tops = await prisma.expense.findMany({ where: { category: "AI", provider: p, createdAt: { gt: at } }, select: { amount: true, currency: true } });
  const topped = tops.reduce((sum, t) => sum + (t.currency === "USD" ? t.amount : rate ? t.amount / rate : 0), 0);
  return Math.max(0, anchor.usd + topped - (sumFrom(cost, tkDay(at)) ?? 0));
}

/** OpenAI qoldig'i: ustoz kiritgan summa − haqiqiy sarf. Qoldiq kiritilmagan yoki haqiqiy sarf noma'lum bo'lsa — null (taxmin bilan ogohlantirilmaydi) */
export async function openaiBalance(prisma: PrismaClient, adminKey: string | undefined): Promise<number | null> {
  const s = await loadFinanceSettings(prisma);
  if (!s.balances?.openai) return null;
  const real = await openaiDailyCosts(adminKey);
  return real && estimate(prisma, "openai", s, (await usdRate(s)).rate, real);
}

function configured(env: Env, p: AiProvider) {
  if (p === "openai") return !!env.OPENAI_API_KEY;
  if (p === "deepseek") return !!env.DEEPSEEK_API_KEY;
  if (p === "openrouter") return !!env.OPENROUTER_API_KEY;
  return !!env.GEMINI_API_KEY;
}

/** 30 kun: kunlik sarf provayder kesimida */
function dailyCost(rows: UsageRow[], costs: Record<AiProvider, DayCost>, now: number): AiDay[] {
  return Array.from({ length: 30 }, (_, i) => {
    const day = tkDay(new Date(now - (29 - i) * DAY));
    const usd: AiDay["usd"] = {};
    for (const p of AI_PROVIDERS) {
      const v = costs[p].get(day);
      if (v) usd[p] = v;
    }
    return { day, usd, requests: rows.filter((r) => r.day === day).reduce((sum, r) => sum + r.requests, 0) };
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
  env: Env,
  balance: number | null,
  s: FinanceSettings,
  cost: DayCost,
  days: string[],
  extra: { real30: number | null; requests30: number },
): AiProviderView {
  const [today, d7, d30] = days;
  const last7 = sumFrom(cost, d7);
  return {
    provider: p,
    configured: configured(env, p),
    balance,
    balanceSource: balance === null ? null : isLive(p) ? "live" : "estimate",
    balanceAt: isLive(p) ? (balance === null ? null : new Date().toISOString()) : (s.balances?.[p]?.at ?? null),
    costSource: p === "openai" && env.OPENAI_ADMIN_KEY ? "real" : "tokens",
    today: sumFrom(cost, today),
    last7,
    last30: sumFrom(cost, d30),
    ...extra,
    daysLeft: balance !== null && last7 ? Math.floor(balance / (last7 / 7)) : null,
  };
}

export async function aiFinance(prisma: PrismaService, env: Env, s: FinanceSettings): Promise<AiFinance> {
  const prices = pricesOf(s);
  const now = Date.now();
  const [rows, first, snaps, { rate }, deepseek, openrouter, real] = await Promise.all([
    usageRows(prisma, new Date(now - 90 * DAY)),
    prisma.aiUsage.findFirst({ orderBy: { createdAt: "asc" }, select: { createdAt: true } }),
    prisma.aiBalance.findMany({
      where: { provider: "deepseek", createdAt: { gte: new Date(now - 30 * DAY) } },
      orderBy: { createdAt: "asc" },
      select: { usd: true },
    }),
    usdRate(s),
    liveBalance("deepseek", env.DEEPSEEK_API_KEY),
    liveBalance("openrouter", env.OPENROUTER_API_KEY),
    openaiDailyCosts(env.OPENAI_ADMIN_KEY),
  ]);
  const days = [0, 6, 29].map((k) => tkDay(new Date(now - k * DAY)));
  const costs = Object.fromEntries(AI_PROVIDERS.map((p) => [p, costByDay(p, rows, prices, real)])) as Record<AiProvider, DayCost>;
  const live = { deepseek, openrouter };
  const providers: AiProviderView[] = [];
  for (const p of AI_PROVIDERS) {
    const balance = isLive(p) ? live[p] : await estimate(prisma, p, s, rate, costs[p]);
    const real30 =
      p === "deepseek" && deepseek !== null
        ? spentFromBalances([...snaps.map((x) => x.usd), deepseek])
        : p === "openai" && real
          ? sumFrom(costs.openai, days[2])
          : null;
    const requests30 = rows.filter((r) => r.provider === p && r.day >= days[2]).reduce((sum, r) => sum + r.requests, 0);
    providers.push(providerView(p, env, balance, s, costs[p], days, { real30, requests30 }));
  }
  return {
    providers,
    days: dailyCost(rows, costs, now),
    models: modelRows(
      rows.filter((x) => x.day >= days[2]),
      prices,
    ),
    settings: { prices, usdRate: s.usdRate ?? null, balances: s.balances ?? {} },
    trackingSince: first?.createdAt.toISOString() ?? null,
  };
}
