import type { Prisma, PrismaClient } from "@onatili/db";
import { ABSENCE_KINDS, ABSENCE_LABELS, absenceDayWord, addDays, daysBetween, quietUntil, tashkentToday } from "@onatili/shared";
import { fullName } from "../advisor/facts";
import { ymdOf } from "../billing/offline-period";
import type { Keyboard, NotifyJob } from "../notify/notify.service";
import { esc } from "../notify/telegram";

/** Ustoz adashib «Kelmadi» bosib darrov tuzatsa, xabar ketmasin: shuncha kutiladi */
export const ASK_DELAY_MS = 5 * 60_000;
/** Javob bo'lmasa ertasi kuni shu soatdan (Toshkent) bir marta qayta so'raladi */
const REASK_HOUR = 10;
const BATCH = 200;

/** Savol qachon ketadi: bir necha daqiqadan keyin, kechasi bo'lsa ertalab */
export function askTime(now: number = Date.now()): Date {
  const at = now + ASK_DELAY_MS;
  return quietUntil(at) ?? new Date(at);
}

const askSelect = {
  id: true,
  date: true,
  askAt: true,
  corrected: true,
  group: { select: { name: true } },
  student: {
    select: {
      user: { select: { firstName: true, lastName: true, telegramId: true, isBlocked: true } },
      parents: { where: { status: "APPROVED" }, select: { parent: { select: { telegramId: true, isBlocked: true } } } },
    },
  },
} satisfies Prisma.AttendanceSelect;
type AskRow = Prisma.AttendanceGetPayload<{ select: typeof askSelect }>;

const CODES = { SICK: "s", FAMILY: "f", OTHER: "o" } as const;
/** Bot (bot/src/absence.ts) shu data'ni internal/absence-answer ga yuboradi */
export const askKeyboard = (attendanceId: string): Keyboard => [
  ABSENCE_KINDS.map((k) => ({ text: ABSENCE_LABELS[k], data: `ab:${CODES[k]}:${attendanceId}` })),
];

/** Bitta o'quvchi haqida ota-onasiga va o'ziga savol */
function askJobs(r: AskRow, today: string, again: boolean): { name: string; data: NotifyJob }[] {
  const day = absenceDayWord(ymdOf(r.date), today);
  const group = `<b>${esc(r.group.name)}</b>`;
  const head = r.corrected && !again ? "✏️ <b>Tuzatish</b>\n" : "";
  const keyboard = askKeyboard(r.id);
  const job = (chatId: bigint, text: string) => ({ name: "send", data: { chatId: String(chatId), text, keyboard } });
  const { user, parents } = r.student;
  const toParents = parents.flatMap(({ parent: p }) =>
    p.telegramId === null || p.isBlocked ? [] : [job(p.telegramId, `${head}<b>${esc(fullName(user))}</b> ${day} ${group} darsiga kelmadi. Nega kelmadi?`)],
  );
  const toStudent = user.telegramId === null || user.isBlocked ? [] : [job(user.telegramId, `Siz ${day} ${group} darsiga kelmadingiz. Nega?`)];
  return [...toParents, ...toStudent];
}

type Enqueue = (jobs: { name: string; data: NotifyJob }[]) => Promise<unknown>;

/** Birinchi savol: vaqti kelganlar. Avval band qilinadi (shu payt ustoz tuzatsa yoki worker ikkita bo'lsa, ikki marta ketmaydi) */
async function askFirst(prisma: PrismaClient, enqueue: Enqueue, now: Date, today: string) {
  const rows = await prisma.attendance.findMany({
    where: { status: "ABSENT", askAt: { lte: now } },
    select: askSelect,
    orderBy: { askAt: "asc" },
    take: BATCH,
  });
  let sent = 0;
  for (const r of rows) {
    const jobs = askJobs(r, today, false);
    const where = { id: r.id, status: "ABSENT" as const, askAt: r.askAt };
    // Worker uzoq o'chib turgan (eski kun) yoki yozadigan odam yo'q: so'ralmaydi
    if (!jobs.length || daysBetween(ymdOf(r.date), today) > 1) {
      await prisma.attendance.updateMany({ where, data: { askAt: null } });
      continue;
    }
    const claimed = await prisma.attendance.updateMany({ where, data: { askAt: null, askedAt: now, notifiedAt: now } });
    if (!claimed.count) continue;
    try {
      await enqueue(jobs);
    } catch (e) {
      await prisma.attendance.updateMany({ where: { id: r.id, askedAt: now }, data: { askAt: r.askAt, askedAt: null } });
      throw e;
    }
    sent++;
  }
  return sent;
}

/** Javob bo'lmaganlar: so'ralgan kunning ertasiga bir marta */
async function askAgain(prisma: PrismaClient, enqueue: Enqueue, now: Date, today: string) {
  if (new Date(now.getTime() + 5 * 3600_000).getUTCHours() < REASK_HOUR) return 0;
  const start = (ymd: string) => new Date(`${ymd}T00:00:00+05:00`);
  const open = { status: "ABSENT" as const, reasonAt: null, reaskedAt: null, askedAt: { gte: start(addDays(today, -2)), lt: start(today) } };
  const rows = await prisma.attendance.findMany({ where: open, select: askSelect, take: BATCH });
  let sent = 0;
  for (const r of rows) {
    const claimed = await prisma.attendance.updateMany({ where: { ...open, id: r.id }, data: { reaskedAt: now } });
    if (!claimed.count) continue;
    const jobs = askJobs(r, today, true);
    if (!jobs.length) continue;
    try {
      await enqueue(jobs);
    } catch (e) {
      await prisma.attendance.updateMany({ where: { id: r.id, reaskedAt: now }, data: { reaskedAt: null } });
      throw e;
    }
    sent++;
  }
  return sent;
}

/** Worker har daqiqada chaqiradi. Kechasi (21:00–08:00) hech narsa yuborilmaydi */
export async function runAbsenceAsks(prisma: PrismaClient, enqueue: Enqueue, now = new Date()): Promise<{ first: number; again: number }> {
  if (quietUntil(now.getTime())) return { first: 0, again: 0 };
  const today = tashkentToday(now.getTime());
  return { first: await askFirst(prisma, enqueue, now, today), again: await askAgain(prisma, enqueue, now, today) };
}
