import { type DateRange, rangeMonths } from "./date-range";
import { type DayMoney, monthName } from "./month-income";
import { dayWith, formatMoney } from "./format";

/** Diagrammadagi son, mln soʻmda: 2300000 -> «2,3», 6000000 -> «6». Juda kichigi «0» boʻlib qolmaydi: 50000 -> «0,05» */
export function mln(uzs: number, digits = 1): string {
  const n = uzs / 1_000_000;
  const d = Math.abs(n) > 0 && Math.abs(n) < 0.1 ? 2 : digits;
  return String(Number(n.toFixed(d))).replace(".", ",");
}

/**
 * Ustun ikkiga boʻlinadi: qoʻlda qolgani va xarajat. Yozilgan sonlar qoʻshilganda tepadagi jamiga teng chiqsin deb qolgani
 * yaxlitlangan sonlardan ayiriladi (2,05 + 1,75 = 3,8: «2,1» va «1,8» boʻlib qolmasin). Xarajat tushumdan koʻp boʻlsa ustun toʻliq xarajat
 */
export function splitIncome(totalUzs: number, spentUzs: number): { net: number; spent: number; labels: { total: string; net: string; spent: string } } {
  const spent = Math.min(spentUzs, totalUzs);
  const t = Math.round(totalUzs / 100_000);
  const s = Math.round(spentUzs / 100_000);
  const small = totalUzs < 1_000_000 || spentUzs < 100_000;
  return {
    net: totalUzs - spent,
    spent,
    labels: { total: mln(totalUzs), net: small ? mln(totalUzs - spentUzs) : mln((t - s) * 100_000), spent: mln(spentUzs) },
  };
}

export interface PayDays {
  /** Birinchi va oxirgi ustun: oyning kuni */
  first: number;
  last: number;
  /** Bir necha oy tanlangan: ustun — oyning shu kuni, hamma oylar yigʻindisi */
  several: boolean;
  days: { n: number; amountUzs: number }[];
  /** «Eng koʻpi 8-dekabrda: 2 300 000 soʻm» */
  best: string | null;
}

const at = (n: number, month: string, several: boolean) => (several ? `oyning ${n}-kunlarida` : `${n}-${monthName(month)}da`);
/** Bosilgan ustunning yozuvi */
export const dayLine = (n: number, amountUzs: number, range: DateRange, several: boolean) =>
  `${at(n, range.to, several).replace(/^./, (c) => c.toUpperCase())}: ${formatMoney(amountUzs)}`;

/** «Toʻlov kunlari»: bitta oyda kunma-kun; uzunroq davrda oyning qaysi kunlarida toʻlashlari (31 ustundan oshmaydi, telefonga sigʻadi) */
export function payDays(list: DayMoney[], range: DateRange): PayDays {
  const several = rangeMonths(range).length > 1;
  const sums = new Map<number, number>();
  for (const x of list) {
    const n = Number(x.day.slice(8));
    sums.set(n, (sums.get(n) ?? 0) + x.amountUzs);
  }
  const days = [...sums].map(([n, amountUzs]) => ({ n, amountUzs })).sort((a, b) => a.n - b.n);
  const top = days.reduce<(typeof days)[number] | null>((m, x) => (!m || x.amountUzs > m.amountUzs ? x : m), null);
  return {
    first: several ? 1 : Number(range.from.slice(8)),
    last: several ? 31 : Number(range.to.slice(8)),
    several,
    days,
    best:
      top &&
      `Eng koʻpi ${several ? at(top.n, range.to, true) : dayWith(`${range.to.slice(0, 8)}${String(top.n).padStart(2, "0")}`, "da", range.to)}: ${formatMoney(top.amountUzs)}`,
  };
}

/**
 * Soni yoziladigan kunlar: kattasi birinchi. Qoʻshni yozuvga (deyarli bir balandlikda boʻlsa) yoki yonidagi balandroq ustunga
 * tegadigani yozilmaydi: ustun bosilsa baribir koʻrinadi. gap: ikki yozuv, near: yozuv va balandroq ustun orasidagi kun
 */
export function labelledDays(days: PayDays["days"], gap: number, near = 2): Set<number> {
  const max = Math.max(1, ...days.map((x) => x.amountUzs));
  const out: PayDays["days"] = [];
  for (const x of [...days].sort((a, b) => b.amountUzs - a.amountUzs)) {
    const byBar = days.some((b) => b.amountUzs > x.amountUzs && Math.abs(b.n - x.n) < near);
    const byText = out.some((o) => Math.abs(o.n - x.n) < gap && (o.amountUzs - x.amountUzs) / max < 0.14);
    if (!byBar && !byText) out.push(x);
  }
  return new Set(out.map((x) => x.n));
}

/** Ustunlar ostidagi kunlar: soni yozilgani va ikki chet, bir-biriga tegmasin */
export function dayTicks(p: PayDays, labelled: Set<number>): number[] {
  const out: number[] = [];
  const amount = new Map(p.days.map((x) => [x.n, x.amountUzs]));
  const order = [...labelled].sort((a, b) => (amount.get(b) ?? 0) - (amount.get(a) ?? 0));
  for (const n of [...order, p.first, p.last]) if (out.every((o) => Math.abs(o - n) >= 2)) out.push(n);
  return out.sort((a, b) => a - b);
}
