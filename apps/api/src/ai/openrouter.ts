import { getJson, type HttpReply, postJson } from "./http";

/**
 * OpenRouter orqali DeepSeek V4.1 Flash (Relace): chiqish tokeni DeepSeek'ning o'zidan 3–6 barobar arzon.
 * OPENROUTER_API_KEY bo'lsa birinchi urinish shu yerga; har qanday xatoda (mablag' tugagan, kalit yaroqsiz, Relace ishlamayapti)
 * so'rov DeepSeek'ning o'ziga o'tadi (deepseek.ts). Kalitni .env dan olib tashlash — to'liq eski holat.
 */
const HOST = "openrouter.ai";
export const OPENROUTER_MODEL = "deepseek/deepseek-v4.1-flash";
const PROVIDER = { only: ["relace/fp4"], allow_fallbacks: false };

export interface ChatBody {
  model: string;
  max_tokens: number;
  thinking: { type: "enabled" | "disabled" };
  reasoning_effort?: string;
  [key: string]: unknown;
}

/** DeepSeek so'rovini OpenRouter ko'rinishiga o'giradi: fikrlash `reasoning` maydonida beriladi */
export function toRouterBody({ thinking, reasoning_effort, ...rest }: ChatBody) {
  const effort = reasoning_effort === "max" ? "xhigh" : (reasoning_effort ?? "high");
  return { ...rest, model: OPENROUTER_MODEL, provider: PROVIDER, reasoning: thinking.type === "enabled" ? { effort } : { enabled: false } };
}

/**
 * Relace ba'zan tayyor JSON'ni `content` emas, `reasoning` oxiriga yozadi (content bo'sh keladi).
 * Faqat fikrlash matni aynan to'liq JSON obyekti bilan tugasa olinadi: o'rtadagi qoralama javob hisoblanmaydi.
 */
export function jsonTail(reasoning: string | null | undefined): string | null {
  const s = reasoning?.trim() ?? "";
  if (!s.endsWith("}")) return null;
  for (let i = s.indexOf("{"); i >= 0; i = s.indexOf("{", i + 1)) {
    const tail = s.slice(i);
    try {
      JSON.parse(tail);
      return tail;
    } catch {
      // bu qavs javobning boshi emas — keyingisi
    }
  }
  return null;
}

interface RouterReply {
  choices?: { finish_reason?: string; message?: { content?: string | null; reasoning?: string | null } }[];
  error?: { message?: string };
}

/** Javob matni bo'lsa — javob; aks holda null (chaqiruvchi DeepSeek'ning o'ziga o'tadi). Xato tashlamaydi */
export async function askRouter(apiKey: string, body: ChatBody, timeoutMs: number): Promise<HttpReply | null> {
  let timer: NodeJS.Timeout | undefined;
  try {
    // OpenRouter kutish paytida bo'sh satrlar yuborib turadi va socket timeout ishlamaydi: umumiy muddat alohida
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("AI timeout")), timeoutMs);
    });
    const r = await Promise.race([postJson(HOST, "/api/v1/chat/completions", apiKey, toRouterBody(body), timeoutMs), deadline]);
    const j = r.json as RouterReply | null;
    const choice = j?.choices?.[0];
    if (r.status === 200 && choice?.message?.content?.trim()) return r;
    const tail = r.status === 200 && body.response_format && choice?.finish_reason === "stop" ? jsonTail(choice.message?.reasoning) : null;
    if (tail) return { status: 200, json: { choices: [{ message: { content: tail } }] } };
    console.warn(`[openrouter] ${r.status}: ${j?.error?.message ?? "bo'sh javob"} — DeepSeek'ning o'ziga o'tildi`);
  } catch (e) {
    console.warn(`[openrouter] ${(e as Error).message} — DeepSeek'ning o'ziga o'tildi`);
  } finally {
    clearTimeout(timer);
  }
  return null;
}

/** Hisobdagi qoldiq (USD): sotib olingan kredit − sarf. Bilib bo'lmasa — null */
export async function openrouterBalance(apiKey: string): Promise<number | null> {
  const r = await getJson(HOST, "/api/v1/credits", apiKey, 20_000);
  const d = (r.json as { data?: { total_credits?: number; total_usage?: number } } | null)?.data;
  if (r.status !== 200 || typeof d?.total_credits !== "number" || typeof d.total_usage !== "number") return null;
  return d.total_credits - d.total_usage;
}
