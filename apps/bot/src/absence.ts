/**
 * «Nega kelmadi?»: kelmagan o'quvchining ota-onasi va o'ziga worker yuborgan savol (api/src/absence/ask-runner.ts) ostidagi tugmalar.
 * Kasal va Oilaviy sabab darhol yoziladi; «Boshqa»da keyingi matn sabab bo'ladi (API'dagi internal/inbox oladi).
 */
import type { Bot, Context } from "grammy";

type Internal = <T>(path: string, body: object) => Promise<T>;
interface Reply {
  status: "saved" | "already" | "write" | "came" | "denied";
  text?: string;
}

const KINDS: Record<string, string> = { s: "SICK", f: "FAMILY", o: "OTHER" };

/** Savol ostiga javobni yozib, tugmalarni olib tashlaydi. Matn formati (entities) saqlanadi */
async function close(ctx: Context, line: string) {
  const m = ctx.callbackQuery?.message;
  if (!m || !("text" in m) || !m.text) return;
  await ctx.editMessageText(`${m.text}\n\n${line}`, { entities: m.entities }).catch(() => {});
}

export function registerAbsence(bot: Bot, internal: Internal, redact: (e: unknown) => string) {
  bot.callbackQuery(/^ab:([sfo]):([A-Za-z0-9_-]{1,40})$/, async (ctx) => {
    let r: Reply;
    try {
      r = await internal<Reply>("absence-answer", { telegramId: ctx.from.id, attendanceId: ctx.match[2], kind: KINDS[ctx.match[1] ?? ""] });
    } catch (e) {
      console.error("absence:", redact(e));
      await ctx.answerCallbackQuery({ text: "Hozir saqlab boʻlmadi, birozdan keyin qayta bosing.", show_alert: true });
      return;
    }
    if (r.status === "denied") {
      await ctx.answerCallbackQuery({ text: "Bu savol sizga tegishli emas.", show_alert: true });
      return;
    }
    await ctx.answerCallbackQuery();
    if (r.status === "write") {
      await ctx.reply("Sababini shu yerga yozing.", { reply_markup: { force_reply: true, input_field_placeholder: "Masalan: toʻyga ketdik" } });
      return;
    }
    const line = {
      saved: `✅ Javobingiz: ${r.text ?? ""}. Rahmat, ustozga koʻrinadi.`,
      already: `✅ Sababi aytilgan: ${r.text ?? ""}.`,
      came: "Ustoz davomatni tuzatdi, javob shart emas.",
    }[r.status];
    await close(ctx, line);
  });
}
