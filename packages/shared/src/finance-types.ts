import { z } from "zod";

/** Hisob-kitob: kirim (o'quvchi to'lovlari), chiqim (ustoz kiritadi), AI hisoblari */

export const AI_PROVIDERS = ["openai", "deepseek", "gemini", "openrouter"] as const;
export type AiProvider = (typeof AI_PROVIDERS)[number];
export const AI_PROVIDER_LABELS: Record<AiProvider, string> = {
  openai: "OpenAI (GPT)",
  deepseek: "DeepSeek",
  gemini: "Google Gemini",
  openrouter: "OpenRouter (DeepSeek)",
};

export const EXPENSE_CATEGORIES = ["SALARY", "PARTNER", "RENT", "AI", "SERVER", "ADS", "OTHER"] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];
export const EXPENSE_LABELS: Record<ExpenseCategory, string> = {
  AI: "🤖 AI hisobini toʻldirish",
  SERVER: "🖥 Server, domen",
  ADS: "📣 Reklama",
  SALARY: "👥 Yordamchilar (maosh)",
  PARTNER: "🤝 Sherik ustoz ulushi",
  RENT: "🏠 Ijara",
  OTHER: "📦 Boshqa",
};

/** 1 mln token narxi, USD */
export interface ModelPrice {
  input: number;
  cached: number;
  output: number;
}

/**
 * Boshlang'ich narxlar (2026-12, provayder sahifalari va narx agregatorlaridan). Ustoz «AI» bo'limida o'zgartira oladi.
 * deepseek-flash: arzon soatlar narxi (api-docs.deepseek.com, 2026-12-11); dush–juma 06–09 va 11–15 (Toshkent) ikki baravar.
 * deepseek/deepseek-v4.1-flash: OpenRouter, Relace fp4.
 * gemini-3.8-flash: kirish narxi 2026-12-31 gacha; 2027-01-01 dan ikki baravar ($1.5 / $7.5)
 */
export const DEFAULT_PRICES: Record<string, ModelPrice> = {
  "gpt-6-luna": { input: 0.1, cached: 0.01, output: 0.5 },
  "gpt-5.6-luna": { input: 0.2, cached: 0.02, output: 1.2 },
  "deepseek-flash": { input: 0.15, cached: 0.003, output: 0.6 },
  "deepseek/deepseek-v4.1-flash": { input: 0.15, cached: 0.02, output: 0.2 },
  "gemini-3.8-flash": { input: 0.75, cached: 0.075, output: 3.75 },
};

export interface TokenUsage {
  inputTokens: number;
  cachedTokens: number;
  outputTokens: number;
}

/** Tokenlar narxi (USD). Narx noma'lum bo'lsa — null */
export function usageCost(u: TokenUsage, price: ModelPrice | undefined): number | null {
  if (!price) return null;
  const fresh = Math.max(0, u.inputTokens - u.cachedTokens);
  return (fresh * price.input + u.cachedTokens * price.cached + u.outputTokens * price.output) / 1_000_000;
}

/** Qoldiqlar ketma-ketligidan haqiqiy sarf: faqat kamayishlar (to'ldirish — o'sish — sarf emas) */
export function spentFromBalances(balances: number[]): number {
  let spent = 0;
  for (let i = 1; i < balances.length; i++) spent += Math.max(0, balances[i - 1] - balances[i]);
  return spent;
}

const price = z.object({ input: z.number().min(0).max(1000), cached: z.number().min(0).max(1000), output: z.number().min(0).max(1000) });

export const expenseInput = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Sana notoʻgʻri"),
  category: z.enum(EXPENSE_CATEGORIES),
  amount: z.number({ message: "Summani kiriting" }).positive("Summa 0 dan katta boʻlsin").max(1e12),
  currency: z.enum(["UZS", "USD"]),
  provider: z.enum(AI_PROVIDERS).nullish(),
  note: z.string().trim().max(300).nullish(),
  /** Har oy shu kuni takrorlanadi */
  repeats: z.boolean().default(false),
  /** Ochilgan oynaning kaliti: tugma ikki marta bosilsa ham bitta yozuv */
  key: z.string().min(8).max(80).optional(),
});
export type ExpenseInput = z.infer<typeof expenseInput>;
export type ExpenseForm = z.input<typeof expenseInput>;

export const financeSettingsInput = z.object({
  prices: z.record(z.string().min(1).max(80), price).optional(),
  /** Dollar kursi qo'lda (bo'sh: Markaziy bank kursi) */
  usdRate: z.number().positive().max(1e6).nullish(),
  /** API'si qoldiqni aytmaydigan provayder: ustoz kabinetda ko'rgan qoldiq va payti */
  balances: z.partialRecord(z.enum(AI_PROVIDERS), z.object({ usd: z.number().min(0).max(1e6), at: z.string() }).nullable()).optional(),
});
export type FinanceSettings = z.infer<typeof financeSettingsInput>;

export interface ExpenseRow {
  id: string;
  date: string;
  category: ExpenseCategory;
  amount: number;
  currency: "UZS" | "USD";
  provider: AiProvider | null;
  note: string | null;
  amountUzs: number;
  author: string | null;
  /** Har oy takrorlanadi: `date` shu davrdagi kuni, `since` birinchi kuni, `until` to'xtatilgan bo'lsa oxirgi kuni */
  repeats: boolean;
  since: string;
  until: string | null;
}

export interface FinanceMonth {
  month: string;
  /** Kirim: faqat esse tekshiruvi to'lovlari, so'm (oylik to'lovlar «To'lovlar» bo'limida) */
  essays: number;
  /** Chiqim, so'm (dollardagisi kurs bo'yicha) */
  expenses: number;
  byCategory: Partial<Record<ExpenseCategory, number>>;
}

export interface FinanceSummary {
  month: string;
  usdRate: number | null;
  usdRateSource: "manual" | "cbu" | null;
  months: FinanceMonth[];
  /** AI'ga shu oy ketgan (taxminiy, tokenlardan), so'm */
  aiThisMonthUzs: number | null;
}

export interface AiProviderView {
  provider: AiProvider;
  configured: boolean;
  /** Qoldiq, USD. live: provayder API'sidan; estimate: ustoz kiritgan qoldiq + to'ldirish − sarf */
  balance: number | null;
  balanceSource: "live" | "estimate" | null;
  balanceAt: string | null;
  /** Sarf qayerdan: real — provayder hisobidan (OpenAI admin kaliti), tokens — tokenlar × narx (taxminiy) */
  costSource: "real" | "tokens";
  /** Sarf (tokenlardan), USD */
  today: number | null;
  last7: number | null;
  last30: number | null;
  /** Haqiqiy sarf, oxirgi 30 kun: DeepSeek — qoldiq o'zgarishidan, OpenAI — Costs API'dan */
  real30: number | null;
  /** Shu sur'atda qoldiq necha kunga yetadi */
  daysLeft: number | null;
  requests30: number;
}

export interface AiDay {
  day: string;
  usd: Partial<Record<AiProvider, number>>;
  requests: number;
}

export interface AiModelRow {
  provider: AiProvider;
  model: string;
  requests: number;
  inputTokens: number;
  cachedTokens: number;
  outputTokens: number;
  usd: number | null;
  price: ModelPrice | null;
}

export interface AiFinance {
  providers: AiProviderView[];
  days: AiDay[];
  models: AiModelRow[];
  settings: { prices: Record<string, ModelPrice>; usdRate: number | null; balances: Partial<Record<AiProvider, { usd: number; at: string } | null>> };
  /** Sarf yozila boshlagan payt (bundan oldingisi yo'q) */
  trackingSince: string | null;
}
