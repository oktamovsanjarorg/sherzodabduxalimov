/**
 * Havola orqali kelgan ota-ona yoki o'quvchi raqamini tugma o'rniga matn qilib yozib yubordi. Bunday xabar ustozga yuborilmaydi,
 * tugma qayta ko'rsatiladi. Yozilgan raqam qabul qilinmaydi: faqat tugma raqam shu Telegram hisobiniki ekanini tasdiqlaydi
 */
import { type Bot, Keyboard } from "grammy";

type Internal = <T>(path: string, body: object) => Promise<T>;

/** Faqat telefon raqami yozilgan xabar: «+998 93 123-45-67», «931234567» */
export const looksLikePhone = (t: string) => /^\+?[\d\s()-]{9,20}$/.test(t.trim()) && t.replace(/\D/g, "").length >= 9;

export function registerTypedPhone(bot: Bot, internal: Internal) {
  bot.on("message:text", async (ctx, next) => {
    if (ctx.chat.type !== "private" || !looksLikePhone(ctx.message.text)) return next();
    const r = await internal<{ pending: boolean }>("parent-pending/peek", { telegramId: ctx.from.id }).catch(() => ({ pending: false }));
    if (!r.pending) return next();
    await ctx.reply("Raqamni yozish shart emas 🙂 Pastdagi <b>«📱 Raqamni ulashish»</b> tugmasini bosing: Telegram raqamingizni oʻzi yuboradi.", {
      parse_mode: "HTML",
      reply_markup: new Keyboard().requestContact("📱 Raqamni ulashish").resized().oneTime(),
    });
  });
}
