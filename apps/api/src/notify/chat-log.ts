import type { PrismaClient } from "@onatili/db";
import { STAFF_ROLES } from "@onatili/shared";
import type { NotifyJob } from "./notify.service";

/** HTML xabarni oddiy matnga (yozishma tarixida ko'rsatish uchun) */
export function htmlToText(html: string) {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .trim();
}

/**
 * Bot yuborgan xabar ota-ona/o'quvchi yozishmasiga «bot xabari» (via system) bo'lib yoziladi: ustoz «Xabarlar»da
 * botning shu odam bilan butun jarayonini ko'radi. Xodimlarga yuborilgani, o'chirish/tahrirlash va ustoz javobi (allaqachon saqlangan) yozilmaydi
 */
export async function logBotOut(
  prisma: PrismaClient,
  chatId: string,
  text: string,
  media?: { kind: "photo" | "voice"; fileId?: string | null },
  problem = false,
) {
  const user = await prisma.user.findUnique({ where: { telegramId: BigInt(chatId) }, select: { id: true, role: true } });
  if (!user || STAFF_ROLES.includes(user.role)) return;
  const plain = htmlToText(text).slice(0, 4000);
  if (!plain && !media) return;
  await prisma.chatMessage.create({
    data: {
      userId: user.id,
      direction: "OUT",
      text: plain || null,
      mediaKind: media?.kind ?? null,
      mediaFileId: media?.fileId ?? null,
      via: "system",
      handledAt: new Date(),
      problem,
    },
  });
}

/** Telegram rad etdi (403 — botni bloklagan, 400 — boshqa sabab): ustoz yozishmada qizil belgi bilan ko'radi */
export async function logNotifyFailure(prisma: PrismaClient, d: NotifyJob, status: number, description?: string) {
  if (d.deleteMessageId || d.editMessageId || d.notice) return;
  const why = status === 403 ? "odam botni bloklagan yoki o'chirgan" : `Telegram rad etdi (${description ?? status})`;
  await logBotOut(prisma, d.chatId, `⚠️ Yetkazilmadi: ${why}\n\n${d.text}`, undefined, true);
}

/** Navbatdagi xabar yuborilgach: yozishmaga kerakmi */
export async function logNotifyJob(prisma: PrismaClient, d: NotifyJob, photoFileId?: string) {
  if (d.deleteMessageId || d.editMessageId || d.notice || d.chatLogged) return;
  const button = d.button ? `\n[${d.button.text}]` : d.extra?.link ? `\n[${d.extra.link.text}]` : "";
  await logBotOut(prisma, d.chatId, d.text + button, d.extra?.photo ? { kind: "photo", fileId: photoFileId ?? d.extra.photo } : undefined);
}
