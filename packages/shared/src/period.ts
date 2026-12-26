/**
 * To'lov davri: har o'quvchining o'z sanasidan (masalan, 05.11 – 04.12). Sanalar "YYYY-MM-DD" matni,
 * vaqt zonasi bilan bog'liq xato bo'lmasligi uchun hammasi UTC yarim tunida hisoblanadi.
 */
export const YMD_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

const toDate = (ymd: string) => new Date(`${ymd}T00:00:00Z`);
const toYmd = (d: Date) => d.toISOString().slice(0, 10);

/** Toshkent (UTC+5) bo'yicha bugungi sana */
export const tashkentToday = (now: number = Date.now()) => toYmd(new Date(now + 5 * 3600 * 1000));

export const addDays = (ymd: string, days: number) => toYmd(new Date(toDate(ymd).getTime() + days * 86_400_000));

/** b - a, kunlarda (b keyin bo'lsa musbat) */
export const daysBetween = (a: string, b: string) => Math.round((toDate(b).getTime() - toDate(a).getTime()) / 86_400_000);

/** n oydan keyingi sana: 31.01 + 1 -> 28.02 (oy kunlari yetmasa, oyning oxirgi kuni). Har doim boshlang'ich kundan hisoblanadi */
export function addMonths(ymd: string, n: number): string {
  const [y, m, d] = ymd.split("-").map(Number) as [number, number, number];
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate(); // nishon oyning kunlari soni
  return toYmd(new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))));
}

/** Bir oydan keyingi sana */
export const addMonth = (ymd: string) => addMonths(ymd, 1);

/** n oylik davr oxiri: boshidan n oy keyingi sanadan bir kun oldin (25.11, 2 -> 24.01) */
export const periodEndFor = (start: string, months: number) => addDays(addMonths(start, months), -1);

/** Davr oxiri: boshidan bir oy keyingi sanadan bir kun oldin (05.11 -> 04.12) */
export const defaultPeriodEnd = (start: string) => periodEndFor(start, 1);

/**
 * Tanlangan oy («noyabr» qatoridagi «To'ladi») uchun davr boshi: o'quvchining o'z kuni bilan, lekin aynan shu oyda.
 * next — navbatdagi davr boshi, startedOn — o'qishni boshlagan kun (undan oldin davr boshlanmaydi)
 */
export function periodStartInMonth(month: string, next: string, startedOn: string | null): string {
  if (next.slice(0, 7) === month) return next;
  const { start, end } = monthBounds(month);
  const own = `${month}-${(startedOn ?? next).slice(8, 10)}`;
  const day = own > end ? end : own;
  return startedOn && startedOn > day && startedOn <= end ? startedOn : day < start ? start : day;
}

/** Davr necha to'liq oyga teng (1..12); teng bo'lmasa null (masalan, 15 kunlik) */
export function periodMonths(start: string, end: string): number | null {
  for (let n = 1; n <= 12; n++) if (periodEndFor(start, n) === end) return n;
  return null;
}

/**
 * Bir necha oylik to'lov oylarga bo'linadi: har oy o'z davri va o'z puli bilan (qoldiq so'm birinchi oyga). Aks holda 3 oylik pul
 * hammasi birinchi oy tushumiga tushib, keyingi ikki oy bo'sh ko'rinadi. To'liq oyga teng bo'lmagan davr bo'linmaydi.
 */
export function splitMonths(start: string, end: string, amountUzs: number): { start: string; end: string; amountUzs: number }[] {
  const n = periodMonths(start, end) ?? 1;
  if (n === 1) return [{ start, end, amountUzs }];
  const each = Math.floor(amountUzs / n);
  return Array.from({ length: n }, (_, i) => ({
    start: addMonths(start, i),
    end: periodEndFor(start, i + 1),
    amountUzs: i ? each : amountUzs - each * (n - 1),
  }));
}

/** "2026-11" oyining birinchi va oxirgi kuni */
export function monthBounds(month: string): { start: string; end: string } {
  const [y, m] = month.split("-").map(Number) as [number, number];
  return { start: `${month}-01`, end: toYmd(new Date(Date.UTC(y, m, 0))) };
}

export const monthOfYmd = (ymd: string) => ymd.slice(0, 7);

/** "2026-11-05" -> "05.11" */
export const shortDate = (ymd: string) => `${ymd.slice(8, 10)}.${ymd.slice(5, 7)}`;
export const periodLabel = (start: string, end: string) => `${shortDate(start)} – ${shortDate(end)}`;
