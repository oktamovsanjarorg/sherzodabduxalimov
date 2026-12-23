import { Prisma, type PrismaClient } from "@onatili/db";

/**
 * Bir martalik tabrik daftari: faqat bitta ustozga, faqat shu kunlarda. Panelda birinchi kirganida ochiladi, shu kuni ertalab bot ham eslatadi.
 * Kim ekani bazadagi id bilan belgilanadi (repo ochiq: ism va Telegram ID yozilmaydi). Muddat o'tgach butun papka o'chiriladi.
 */
export const GREETING = {
  id: "2026-12-28",
  userId: "cmw0vsh5q0000lrvd87ubwfab",
  from: new Date("2026-12-28T00:00:00+05:00"),
  to: new Date("2027-01-04T00:00:00+05:00"),
  /** Bot xabari shu oraliqda (worker har soatda tekshiradi): tunda bezovta qilmaydi */
  botFrom: new Date("2026-12-28T08:00:00+05:00"),
  botTo: new Date("2026-12-28T22:00:00+05:00"),
};

export const SEEN_KEY = `greeting:${GREETING.id}:seen`;
export const BOT_KEY = `greeting:${GREETING.id}:bot`;

const TEXT = "📗 Ustoz, sizga bitta tekshirilmagan ish bor.\n\nFan: ona tili. Mavzu: baxt.";

const has = async (prisma: PrismaClient, key: string) => (await prisma.appSetting.count({ where: { key } })) > 0;

/** Shu odamga hozir ochiladimi: o'zi, muddat ichida va hali oxirigacha o'qimagan */
export async function greetingOpen(prisma: PrismaClient, userId: string, now = new Date()) {
  if (userId !== GREETING.userId || now < GREETING.from || now >= GREETING.to) return false;
  return !(await has(prisma, SEEN_KEY));
}

type Send = (chatId: string, text: string, button?: { text: string; webAppUrl: string }) => Promise<unknown>;

/** Bot eslatmasi: bir marta. Belgi oldin qo'yiladi (ikki worker bo'lsa ham bitta xabar), navbatga tushmasa olib tashlanadi */
export async function sendGreeting(prisma: PrismaClient, send: Send, appUrl?: string, now = new Date()) {
  if (now < GREETING.botFrom || now >= GREETING.botTo || (await has(prisma, SEEN_KEY))) return false;
  const user = await prisma.user.findFirst({ where: { id: GREETING.userId, isBlocked: false, telegramId: { not: null } }, select: { telegramId: true } });
  if (!user) return false;
  try {
    await prisma.appSetting.create({ data: { key: BOT_KEY, value: { sentAt: now.toISOString() } } });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return false; // allaqachon yuborilgan
    throw e;
  }
  try {
    await send(String(user.telegramId), TEXT, appUrl ? { text: "Daftarni ochish", webAppUrl: appUrl } : undefined);
  } catch (e) {
    await prisma.appSetting.deleteMany({ where: { key: BOT_KEY } });
    throw e;
  }
  return true;
}
