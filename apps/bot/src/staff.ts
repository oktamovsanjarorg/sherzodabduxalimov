/**
 * Ustoz uchun bot qismi: /navbat (kutayotgan so'rovlar, birma-bir ko'rib chiqish, bitta xabar tahrirlanib boradi)
 * va ustozga kelgan kartalardagi tugmalar. Hamma qaror API'da (internal/review, internal/queue).
 */
import { type Bot, InlineKeyboard } from "grammy";
import { isStaleMessageError } from "@onatili/shared";

type Internal = <T>(path: string, body: object) => Promise<T>;

type Buttons = { text: string; data: string; style?: "success" | "danger" | "primary" }[][];
/** /navbat xabari: rich ko'rinish, oddiy matn zaxirasi va tugmalar */
interface QueueView {
  rich: string;
  text: string;
  keyboard: Buttons;
}
interface ReviewReply {
  toast: string;
  alert?: boolean;
  result?: string;
  keyboard?: Buttons | null;
  /** Rich xabar hal qilingandagi ko'rinishi (html) */
  rich?: string;
  queue?: QueueView;
}

const markup = (rows: Buttons) =>
  InlineKeyboard.from(rows.map((row) => row.map((b) => ({ ...InlineKeyboard.text(b.text, b.data), ...(b.style ? { style: b.style } : {}) }))));

export function registerStaff(bot: Bot, internal: Internal, redact: (e: unknown) => string) {
  // Ustoz: kutayotgan so'rovlar jadvali, keyin birma-bir ko'rib chiqish (bitta xabar tahrirlanib boradi)
  bot.command("navbat", async (ctx) => {
    if (ctx.chat.type !== "private" || !ctx.from) return;
    try {
      const v = await internal<QueueView | { denied: true }>("queue", { telegramId: ctx.from.id });
      if ("denied" in v) {
        await ctx.reply("Bu buyruq faqat ustoz uchun.");
        return;
      }
      const reply_markup = markup(v.keyboard);
      await ctx.replyWithRichMessage({ html: v.rich }, { reply_markup }).catch(() => ctx.reply(v.text, { parse_mode: "HTML", reply_markup }));
    } catch (e) {
      console.error("navbat:", redact(e));
      await ctx.reply("Hozir ochib boʻlmadi, birozdan keyin qayta urinib koʻring.");
    }
  });

  bot.on("callback_query:data", async (ctx) => {
    try {
      const r = await internal<ReviewReply>("review", { telegramId: ctx.from.id, data: ctx.callbackQuery.data });
      console.log(`[review] ${ctx.from.id} ${ctx.callbackQuery.data}: ${r.result ?? r.toast}`);
      await ctx.answerCallbackQuery({ text: r.toast || undefined, show_alert: r.alert });
      const message = ctx.callbackQuery.message;
      const q = r.queue;
      if (q) {
        const reply_markup = markup(q.keyboard);
        await ctx
          .editMessageText({ html: q.rich }, { reply_markup })
          .catch(() => ctx.editMessageText(q.text, { parse_mode: "HTML", reply_markup }))
          .catch((e: unknown) => {
            if (!isStaleMessageError(e)) throw e; // ko'rinish o'zgarmagan yoki xabar yo'q
          });
        return;
      }
      // Hal qilingan karta chatdan olib tashlanadi (API boshqa ustozlardagi nusxalarni ham o'chiradi).
      // 48 soatdan eski bo'lsa o'chmaydi: unda pastdagi kabi qisqartiriladi
      if (
        r.result &&
        (await ctx.deleteMessage().then(
          () => true,
          () => false,
        ))
      )
        return;
      if (r.result && r.rich && message && "rich_message" in message && message.rich_message) {
        // Ustozga kelgan rich karta: kim haqida + natija, tugmalarsiz
        await ctx.editMessageText({ html: r.rich });
      } else if (r.result && message?.text) {
        // Hal qilingan xabar bir qatorga qisqaradi: sarlavha (kim) + natija, tugmalarsiz. Chat tozalanadi
        const head = message.text.split("\n")[0] ?? "";
        const entities = message.entities?.filter((e) => e.offset + e.length <= head.length);
        await ctx.editMessageText(`${head}\n${r.result}`, { entities });
      } else if (r.result) {
        await ctx.editMessageReplyMarkup({ reply_markup: undefined }).catch(() => {});
        await ctx.reply(r.result);
      } else if (r.keyboard !== undefined) {
        await ctx.editMessageReplyMarkup({ reply_markup: r.keyboard ? markup(r.keyboard) : undefined });
      }
    } catch (e) {
      // Karta allaqachon o'chirilgan/o'zgargan (boshqa xodim birinchi bosgan): javob toast bilan berilgan, xato emas
      if (isStaleMessageError(e)) return;
      console.error("review:", redact(e));
      await ctx.answerCallbackQuery({ text: "Hozir bajarib boʻlmadi, admin paneldan urinib koʻring.", show_alert: true }).catch(() => {});
    }
  });
}
