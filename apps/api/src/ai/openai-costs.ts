import { getJson } from "./http";

/**
 * OpenAI haqiqiy sarfi (Costs API, admin kalit bilan): Toshkent emas, UTC kunlari bo'yicha, USD.
 * OpenAI qoldiqni API orqali bermaydi — shuning uchun faqat sarf. Bilib bo'lmasa — null.
 * 179 kun (API chegarasi 180 ta kun): qoldiq ancha oldin kiritilgan bo'lsa ham undan keyingi sarf to'liq ayrilsin
 */
let cache: { at: number; days: Map<string, number> | null } | null = null;

interface CostsPage {
  data?: { start_time?: number; results?: { amount?: { value?: number; currency?: string } }[] }[];
}

export async function openaiDailyCosts(adminKey: string | undefined, days = 179): Promise<Map<string, number> | null> {
  if (!adminKey) return null;
  if (cache && Date.now() - cache.at < 10 * 60_000) return cache.days;
  const start = Math.floor((Date.now() - days * 86_400_000) / 1000);
  const r = await getJson("api.openai.com", `/v1/organization/costs?start_time=${start}&bucket_width=1d&limit=${days + 1}`, adminKey, 20_000).catch(() => null);
  let out: Map<string, number> | null = null;
  if (r?.status === 200) {
    out = new Map();
    for (const b of (r.json as CostsPage | null)?.data ?? []) {
      if (!b.start_time) continue;
      const day = new Date(b.start_time * 1000).toISOString().slice(0, 10);
      const usd = (b.results ?? []).filter((x) => (x.amount?.currency ?? "usd") === "usd").reduce((t, x) => t + (x.amount?.value ?? 0), 0);
      out.set(day, (out.get(day) ?? 0) + usd);
    }
  } else if (r) console.error(`[finance] OpenAI Costs API: ${r.status}`);
  cache = { at: Date.now(), days: out };
  return out;
}
