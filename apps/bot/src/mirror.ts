/**
 * «Bot ko'zgusi»: bot ota-ona/o'quvchi bilan nima gaplashgani ustozning «Xabarlar» bo'limida ko'rinsin.
 * - bot yuborgan har bir xabar (salomlashuv, «yetkazildi», havola javoblari)
 * - odamning boshqa ishlovchilar olgan amallari: /start, raqam ulashish, ism yozish
 * Erkin xabarlar inbox.ts orqali alohida saqlanadi (ustozga karta). Xodimlarniki API'da tashlab yuboriladi.
 * Hammasi «yuborib unut»: jurnal xatosi botni sekinlatmaydi va to'xtatmaydi
 */
import type { Bot, Context } from "grammy";

type Internal = <T>(path: string, body: object) => Promise<T>;

/** inbox.ts yozishmaga saqlagan xabarlar: ular jurnalga qayta yozilmaydi */
export const inboxed = new WeakSet<Context>();

const SENDS: Record<string, "text" | "caption"> = {
  sendMessage: "text",
  sendPhoto: "caption",
  sendDocument: "caption",
  sendVoice: "caption",
  sendVideo: "caption",
};

/** HTML (parse_mode) xabar jurnalda oddiy matn bo'lib ko'rinsin: «Xabarlar»da <b> kabi teglar chiqmasin */
export function htmlToPlain(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
}

function incomingText(ctx: Context): string | null {
  const m = ctx.message;
  if (!m) return null;
  if (m.contact) return "📱 Telefon raqamini ulashdi";
  return m.text ?? m.caption ?? null;
}

export function registerMirror(bot: Bot, internal: Internal) {
  const log = (body: object) => void internal("chat-log", body).catch(() => {});

  // Kirgan amallar: ishlovchilardan keyin (inbox olganini bilish uchun)
  bot.use(async (ctx, next) => {
    await next();
    if (ctx.chat?.type !== "private" || !ctx.from || !ctx.message || inboxed.has(ctx)) return;
    const text = incomingText(ctx);
    if (text) log({ telegramId: ctx.from.id, direction: "IN", text });
  });

  // Bot yuborganlari: shaxsiy chatga ketgan har bir xabar
  bot.api.config.use(async (prev, method, payload, signal) => {
    const res = await prev(method, payload, signal);
    const field = SENDS[method];
    const p = payload as { chat_id?: number | string; text?: string; caption?: string; parse_mode?: string };
    const chatId = typeof p.chat_id === "number" ? p.chat_id : Number(p.chat_id);
    if (res.ok && field && chatId > 0) {
      const result = res.result as { photo?: { file_id: string }[]; voice?: { file_id: string } };
      const photo = result.photo?.at(-1)?.file_id;
      const media = photo ? { kind: "photo", fileId: photo } : result.voice ? { kind: "voice", fileId: result.voice.file_id } : null;
      const text = p[field];
      log({ telegramId: chatId, direction: "OUT", text: text && p.parse_mode === "HTML" ? htmlToPlain(text) : (text ?? null), media });
    }
    return res;
  });
}
