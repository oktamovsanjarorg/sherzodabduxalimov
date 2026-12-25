/**
 * Sana, vaqt, pul va telefon ko'rinishi (docs/reja/UIUX.md, "Sana, vaqt, son"). Hamma joyda shu modul:
 * brauzer tiliga bog'liq emas (`12/18/2026` chiqmaydi). Vaqt Toshkent bo'yicha (UTC+5, yozgi vaqt yo'q).
 * Ball uchun `formatScore` (billing-types).
 */
import { addDays, daysBetween, tashkentToday } from "./period";

export const MONTHS_UZ = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentyabr", "oktyabr", "noyabr", "dekabr"] as const;
export const WEEKDAYS_UZ = ["Yakshanba", "Dushanba", "Seshanba", "Chorshanba", "Payshanba", "Juma", "Shanba"] as const;

const NBSP = "\u00a0";
const TZ_MS = 5 * 3600 * 1000;

const parts = (ymd: string) => ymd.split("-").map(Number) as [number, number, number];

/** "16-dekabr" (shu yil) yoki "16-dekabr, 2025" (boshqa yil); `weekday` bo'lsa "Chorshanba, 16-dekabr" */
export function formatDay(ymd: string, opts: { today?: string; weekday?: boolean } = {}): string {
  const [y, m, d] = parts(ymd);
  const thisYear = parts(opts.today ?? tashkentToday())[0];
  const base = `${d}-${MONTHS_UZ[m - 1]}${y === thisYear ? "" : `, ${y}`}`;
  if (!opts.weekday) return base;
  return `${WEEKDAYS_UZ[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ${base}`;
}

/** Gap ichidagi sana: "10-dekabrdan", "28-dekabrda", "10-yanvargacha". Yili faqat uzoq sanada: "2025-yil 3-martdan" */
export function dayWith(ymd: string, suffix: "dan" | "da" | "gacha" | "", today = tashkentToday()): string {
  const [y, m, d] = parts(ymd);
  const far = Math.abs(daysBetween(today, ymd)) > 300 && y !== parts(today)[0];
  return `${far ? `${y}-yil ` : ""}${d}-${MONTHS_UZ[m - 1]}${suffix}`;
}

/** "Bugun 14:02", "Kecha 18:20", boshqa kun "16-dekabr, 14:02", boshqa yil "16-dekabr, 2025" */
export function formatWhen(ts: number, now: number = Date.now()): string {
  const local = new Date(ts + TZ_MS).toISOString();
  const day = local.slice(0, 10);
  const time = local.slice(11, 16);
  const today = tashkentToday(now);
  if (day === today) return `Bugun ${time}`;
  if (day === addDays(today, -1)) return `Kecha ${time}`;
  const label = formatDay(day, { today });
  return label.includes(",") ? label : `${label}, ${time}`;
}

/** "350 000 soʻm": uzilmas bo'shliq bilan, tiyinsiz */
export function formatMoney(amount: number): string {
  const n = Math.round(Math.abs(amount))
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  return `${amount < 0 ? "−" : ""}${n}${NBSP}soʻm`;
}

/** "+998 90 123 45 67"; `short` bo'lsa ro'yxat uchun "…45 67". Tanib bo'lmasa, kiritilganicha */
export function formatPhone(raw: string, short = false): string {
  const digits = raw.replace(/\D/g, "");
  const nine = digits.length === 12 && digits.startsWith("998") ? digits.slice(3) : digits.length === 9 ? digits : null;
  if (!nine) return raw;
  if (short) return `…${nine.slice(5, 7)} ${nine.slice(7)}`;
  return `+998 ${nine.slice(0, 2)} ${nine.slice(2, 5)} ${nine.slice(5, 7)} ${nine.slice(7)}`;
}

/** +998911231234 -> "+998 91 ••• 12 34": raqamning o'rtasi ekranda ko'rinmaydi */
export function maskPhone(phone: string): string {
  const d = phone.replace(/\D/g, "");
  if (d.length < 4) return phone;
  const tail = `••• ${d.slice(-4, -2)} ${d.slice(-2)}`;
  return d.length === 12 && d.startsWith("998") ? `+998 ${d.slice(3, 5)} ${tail}` : tail;
}
