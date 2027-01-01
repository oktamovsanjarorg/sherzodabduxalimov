/**
 * Yozishma: ota-ona yoki o'quvchi botga yozgan har qanday xabar (boshqa ishlovchilar olmagani) ustozga yetadi,
 * ustoz esa o'sha kartaga Reply qilib javob beradi. Hamma qaror API'da (internal/inbox)
 */
import type { Bot, Context } from "grammy";
import { inboxed } from "./mirror";

type Internal = <T>(path: string, body: object) => Promise<T>;
type Media = { kind: "photo" | "voice" | "video" | "document" | "audio"; fileId: string };

/** Xabardagi media: qo'llanmaydiganlari (stiker, dumaloq video, joylashuv) — unsupported */
function mediaOf(m: NonNullable<Context["message"]>): Media | null | "unsupported" {
  const photo = m.photo?.at(-1);
  if (photo) return { kind: "photo", fileId: photo.file_id };
  if (m.voice) return { kind: "voice", fileId: m.voice.file_id };
  if (m.video) return { kind: "video", fileId: m.video.file_id };
  if (m.audio) return { kind: "audio", fileId: m.audio.file_id };
  if (m.document) return { kind: "document", fileId: m.document.file_id };
  if (m.text || m.caption) return null;
  return "unsupported";
}

const ANSWERS: Record<string, string> = {
  ack: "✅ Xabaringiz ustozga yetkazildi. Javob shu chatga keladi.",
  unsupported: "Iltimos, matn, rasm, ovozli xabar yoki fayl yuboring.",
  reason: "✅ Rahmat, sababi ustozga koʻrinadi.",
  gone: "Bu xabar topilmadi: javobni admin paneldagi «Xabarlar» boʻlimidan yozing.",
};

export function registerInbox(bot: Bot, internal: Internal, redact: (e: unknown) => string) {
  bot.on("message", async (ctx) => {
    const m = ctx.message;
    if (ctx.chat.type !== "private" || m.text?.startsWith("/")) return;
    const media = mediaOf(m);
    inboxed.add(ctx);
    try {
      const r = await internal<{ status: string; name?: string }>("inbox", {
        telegramId: ctx.from.id,
        messageId: m.message_id,
        text: m.text ?? m.caption ?? null,
        media: media === "unsupported" ? null : media,
        image: !!m.photo || !!m.document?.mime_type?.startsWith("image/"),
        albumId: m.media_group_id ?? null,
        replyTo: m.reply_to_message?.message_id ?? null,
        unsupported: media === "unsupported",
      });
      console.log(`[inbox] ${ctx.from.id}: ${r.status}`);
      const text = r.status === "sent" ? `✅ Yuborildi: ${r.name ?? ""}` : ANSWERS[r.status];
      if (text) await ctx.reply(text, { reply_parameters: { message_id: m.message_id } });
    } catch (e) {
      console.error("inbox:", redact(e));
      await ctx.reply("Xabarni hozir yetkazib boʻlmadi, birozdan keyin qayta yuboring.");
    }
  });
}
