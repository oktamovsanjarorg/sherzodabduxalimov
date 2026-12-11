import type { AiProvider, TokenUsage } from "@onatili/shared";

/**
 * AI sarfini yozish: har bir muvaffaqiyatli so'rov javobidagi `usage` olinadi va sink'ka beriladi
 * (API va worker ishga tushganda bazaga yozuvchi sink o'rnatadi). Sink yo'q bo'lsa (testlar) — hech narsa qilinmaydi.
 * Xato AI so'roviga hech qachon ta'sir qilmaydi.
 */
export interface AiUsageRecord extends TokenUsage {
  provider: AiProvider;
  model: string;
}

let sink: ((r: AiUsageRecord) => Promise<unknown>) | null = null;
export const setAiUsageSink = (fn: typeof sink) => {
  sink = fn;
};

const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0);
type Json = Record<string, unknown> | null | undefined;
const obj = (v: unknown): Json => (v && typeof v === "object" ? (v as Record<string, unknown>) : null);

/** Provayder javobidan tokenlar (topilmasa — null) */
export function extractUsage(provider: AiProvider, json: unknown): TokenUsage | null {
  const j = obj(json);
  if (provider === "openai") {
    const u = obj(j?.usage);
    if (!u) return null;
    return { inputTokens: n(u.input_tokens), cachedTokens: n(obj(u.input_tokens_details)?.cached_tokens), outputTokens: n(u.output_tokens) };
  }
  if (provider === "openrouter") {
    const u = obj(j?.usage);
    if (!u) return null;
    return { inputTokens: n(u.prompt_tokens), cachedTokens: n(obj(u.prompt_tokens_details)?.cached_tokens), outputTokens: n(u.completion_tokens) };
  }
  if (provider === "deepseek") {
    const u = obj(j?.usage);
    if (!u) return null;
    return { inputTokens: n(u.prompt_tokens), cachedTokens: n(u.prompt_cache_hit_tokens), outputTokens: n(u.completion_tokens) };
  }
  const u = obj(j?.usageMetadata);
  if (!u) return null;
  return { inputTokens: n(u.promptTokenCount), cachedTokens: n(u.cachedContentTokenCount), outputTokens: n(u.candidatesTokenCount) + n(u.thoughtsTokenCount) };
}

const HOSTS: Record<string, AiProvider> = {
  "api.openai.com": "openai",
  "api.deepseek.com": "deepseek",
  "openrouter.ai": "openrouter",
  "generativelanguage.googleapis.com": "gemini",
};

/** Muvaffaqiyatli javobdan keyin chaqiriladi. model: so'rovdagi (sozlamadagi) nom — narx shu bo'yicha */
export function recordAiUsage(host: string, model: string | undefined, json: unknown) {
  const provider = HOSTS[host];
  if (!sink || !provider || !model) return;
  const u = extractUsage(provider, json);
  if (!u || u.inputTokens + u.outputTokens === 0) return;
  sink({ provider, model, ...u }).catch((e: Error) => console.error("[ai-usage] yozib bo'lmadi:", e.message));
}
