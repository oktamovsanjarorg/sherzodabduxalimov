import { MONTHS_UZ } from "./format";
import { addDays, addMonths, monthBounds, monthOfYmd } from "./period";

/** Statistikada tanlangan davr (ikkala kun ham ichida, YYYY-MM-DD, Toshkent kuni). Sahifadagi hamma blok shundan o'qiydi */
export interface DateRange {
  from: string;
  to: string;
}
/** Tepadagi to'rt tugma. ALL: birinchi yozuvdan bugungacha, boshini server aytadi */
export type RangeKind = "MONTH" | "THREE" | "ALL" | "CUSTOM";

/** Davrdagi oylar, eskidan yangiga: ["2026-11", "2026-12"] */
export function rangeMonths({ from, to }: DateRange): string[] {
  const out: string[] = [];
  for (let d = `${monthOfYmd(from)}-01`; d <= to; d = addMonths(d, 1)) out.push(monthOfYmd(d));
  return out;
}

/** Davrning shu oyga tushgan qismi */
export function monthPart(range: DateRange, month: string): DateRange {
  const { start, end } = monthBounds(month);
  return { from: range.from > start ? range.from : start, to: range.to < end ? range.to : end };
}

/** «Shu oy»: 1-kundan bugungacha */
export const thisMonthRange = (today: string): DateRange => ({ from: `${monthOfYmd(today)}-01`, to: today });
export const isThisMonth = (r: DateRange, today: string) => r.from === thisMonthRange(today).from && r.to === today;
/** To'liq oylar: 1-kundan oy oxirigacha yoki bugungacha. Faqat shunda «qancha to'lanishi kerak edi»ni aytsa bo'ladi */
export const isWholeMonths = (r: DateRange, today: string) => r.from.endsWith("-01") && (r.to === today || r.to === monthBounds(monthOfYmd(r.to)).end);

/** Davr tanlash oynasidagi tayyor tugmalar */
export function rangePresets(today: string): { label: string; range: DateRange }[] {
  const month = thisMonthRange(today);
  const last = monthBounds(monthOfYmd(addDays(month.from, -1)));
  const weekday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7; // dushanba = 0
  const year = Number(today.slice(0, 4)) - (today.slice(5) < "09-01" ? 1 : 0);
  return [
    { label: "Bugun", range: { from: today, to: today } },
    { label: "Shu hafta", range: { from: addDays(today, -weekday), to: today } },
    { label: "Shu oy", range: month },
    { label: "Oʻtgan oy", range: { from: last.start, to: last.end } },
    { label: "Oxirgi 3 oy", range: threeMonths(today) },
    { label: "Oʻquv yili boshidan", range: { from: `${year}-09-01`, to: today } },
  ];
}

/** Shu oy va undan oldingi ikki oy */
export const threeMonths = (today: string): DateRange => ({ from: addMonths(thisMonthRange(today).from, -2), to: today });

export function rangeKind(r: DateRange, today: string): Exclude<RangeKind, "ALL"> {
  if (isThisMonth(r, today)) return "MONTH";
  const three = threeMonths(today);
  return r.from === three.from && r.to === three.to ? "THREE" : "CUSTOM";
}

/** «1–26-dekabr», «1-noyabr – 26-dekabr», «26-dekabr»; boshqa yil qatnashsa yili ham: «1-dekabr 2025 – 5-yanvar 2026» */
export function rangeTitle({ from, to }: DateRange, today: string): string {
  const year = today.slice(0, 4);
  const withYear = from.slice(0, 4) !== year || to.slice(0, 4) !== year;
  const day = (d: string) => `${Number(d.slice(8))}-${MONTHS_UZ[Number(d.slice(5, 7)) - 1]}${withYear ? ` ${d.slice(0, 4)}` : ""}`;
  if (from === to) return day(to);
  return monthOfYmd(from) === monthOfYmd(to) ? `${Number(from.slice(8))}–${day(to)}` : `${day(from)} – ${day(to)}`;
}

/**
 * Pul davrda qaysi kuni sanaladi. Pul O'Z OYIDA turadi (TUSHUM.md): shu oyda olingan bo'lsa olingan kuni, oldinroq olingan bo'lsa
 * oyning 1-kuni, keyin olingan bo'lsa oxirgi kuni. Shuning uchun har pulning bitta kuni bor va oylar yig'indisi davr bilan teng.
 */
export function moneyDay(month: string, receivedOn: string): string {
  const { start, end } = monthBounds(month);
  return receivedOn < start ? start : receivedOn > end ? end : receivedOn;
}
export const inRange = (day: string, r: DateRange) => day >= r.from && day <= r.to;
