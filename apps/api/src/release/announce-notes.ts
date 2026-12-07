import { Prisma, type PrismaClient } from "@onatili/db";
import { RELEASE_NOTES, type ReleaseNote } from "./notes";

const KEY = (id: string) => `release-note:${id}`;

export const releaseNoteText = (n: ReleaseNote) => `🆕 <b>Platformada yangilik: ${n.title}</b>\n\n${n.items.map((i) => `• ${i}`).join("\n\n")}`;

/**
 * Worker ishga tushganda (har deploy'dan keyin): hali yuborilmagan yangiliklar ustozlarga boradi.
 * Yuborilgani AppSetting'da belgilanadi; unique kalit tufayli bir nechta worker bo'lsa ham faqat bittasi yuboradi.
 */
export async function announceReleaseNotes(prisma: PrismaClient, send: (chatId: string, text: string) => Promise<unknown>, notes = RELEASE_NOTES) {
  let sent = 0;
  // Eskisidan yangisiga: bir deploy'da bir nechta yangilik bo'lsa tartib bilan boradi
  for (const n of [...notes].reverse()) {
    try {
      await prisma.appSetting.create({ data: { key: KEY(n.id), value: { sentAt: new Date().toISOString() } } });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") continue; // allaqachon yuborilgan
      throw e;
    }
    const teachers = await prisma.user.findMany({ where: { role: "TEACHER", isBlocked: false, telegramId: { not: null } }, select: { telegramId: true } });
    for (const t of teachers) await send(String(t.telegramId), releaseNoteText(n));
    sent++;
  }
  return sent;
}
