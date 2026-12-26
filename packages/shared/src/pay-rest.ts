import type { PaidPeriod } from "./billing-types";
import { formatMoney, MONTHS_UZ } from "./format";
import { daysBetween, periodMonths, splitMonths } from "./period";

/**
 * Oyning bir qismi to'langan. WAIT: qolgani kutilyapti (qarz). DISCOUNT: chegirma, qarz yo'q.
 * Hamma ekran, Excel va eslatma qoldiqni shu fayldan oladi: son hamma joyda bir xil.
 */
export type RestKind = "WAIT" | "DISCOUNT";

export interface RestRecord {
  amountUzs: number;
  /** Yozilgan paytdagi narx. null: eski yozuv */
  priceUzs: number | null;
  rest: RestKind | null;
  note: string | null;
  /** Davr (YYYY-MM-DD), end ham ichida */
  start: string;
  end: string;
}

export interface PayRest {
  priceUzs: number;
  restUzs: number;
  /** false: eski yozuv, ustoz qolganini kutayotganini hali aytmagan. Qarzga qo'shilmaydi, eslatma bormaydi */
  confirmed: boolean;
}

/** To'lov oynasida «Chegirma» tanlangan: izoh shu so'zdan boshlanadi */
export const isDiscountNote = (note: string | null | undefined) => /^\s*chegirma/i.test(note ?? "");

/** Davr necha oylik narxga teng. Bir-ikki kun farq qilsa ham oy (05.11 – 05.12); yarim oylik davrda narx noma'lum: null */
export function monthsIn(start: string, end: string): number | null {
  const days = daysBetween(start, end) + 1;
  return periodMonths(start, end) ?? (days >= 28 ? Math.max(1, Math.round(days / 30.44)) : null);
}

/** Davrning to'liq narxi: oylik narx × oylar. Narx yoki oy noma'lum bo'lsa null */
export function periodPrice(start: string, end: string, feeUzs: number | null): number | null {
  const n = monthsIn(start, end);
  return n && feeUzs ? feeUzs * n : null;
}

/** Shu oydan qancha qolgan; to'liq to'langan, chegirma yoki bepul bo'lsa null. feeUzs — o'quvchining hozirgi narxi */
export function restOf(r: RestRecord, feeUzs: number | null): PayRest | null {
  if (feeUzs === 0 || r.rest === "DISCOUNT") return null;
  if (r.rest === null && (r.priceUzs !== null || !r.amountUzs || isDiscountNote(r.note))) return null;
  const priceUzs = r.priceUzs ?? periodPrice(r.start, r.end, feeUzs);
  if (!priceUzs || priceUzs <= r.amountUzs) return null;
  return { priceUzs, restUzs: priceUzs - r.amountUzs, confirmed: r.rest === "WAIT" };
}

export interface PaidRow {
  start: string;
  end: string;
  amountUzs: number;
  priceUzs: number | null;
  rest: RestKind | null;
}

/**
 * «Toʻladi» qanday yoziladi. Bir necha oyga yetmagan pul avval birinchi oyni to'ldiradi (700 000: 500 000 + 200 000), puli yo'q oy
 * yozilmaydi. Chegirmada pul oylarga teng bo'linadi va qarz qolmaydi.
 */
export function paidRows(p: { start: string; end: string; amountUzs: number; feeUzs: number | null; discount: boolean }): PaidRow[] {
  const even = splitMonths(p.start, p.end, p.amountUzs);
  const price = (r: { start: string; end: string }) => periodPrice(r.start, r.end, p.feeUzs);
  const short = !!p.amountUzs && even.some((r) => r.amountUzs < (price(r) ?? 0));
  let left = p.amountUzs;
  const rows =
    short && !p.discount
      ? even.flatMap((r) => {
          const amountUzs = Math.min(left, even.length > 1 ? (price(r) ?? left) : left);
          left -= amountUzs;
          return amountUzs ? [{ ...r, amountUzs }] : [];
        })
      : even;
  return rows.map((r) => {
    const priceUzs = p.amountUzs ? price(r) : null;
    const less = !!priceUzs && r.amountUzs < priceUzs;
    return { ...r, priceUzs, rest: less ? (p.discount ? "DISCOUNT" : "WAIT") : null };
  });
}

/** Bitta oyning qoldig'i ro'yxatlar uchun */
export interface PartialMonth extends PayRest {
  /** Yozuv oyi (2026-12): «Qolgani» shu oyga yoziladi */
  month: string;
  start: string;
  end: string;
  paidUzs: number;
  /** Oxirgi pul olingan kun */
  paidOn: string;
  /** Shu oy uchun olingan har bir pul, eskisi birinchi */
  money: { amountUzs: number; paidOn: string }[];
}

/** Tasdiqlangan qoldiqlar yig'indisi: qarz, eslatma va ilovalar shu sonni ko'rsatadi */
export const restTotal = (list: readonly Pick<PartialMonth, "restUzs" | "confirmed">[]) => list.reduce((t, x) => t + (x.confirmed ? x.restUzs : 0), 0);

const day = (ymd: string) => `${Number(ymd.slice(8, 10))}-${MONTHS_UZ[Number(ymd.slice(5, 7)) - 1]}`;

/** O'quvchi va ota-onaga: davri tugamagan, lekin bir qismi to'lanmagan */
export function restText(restUzs: number, history: readonly PaidPeriod[] = []): { title: string; sub: string } {
  const open = history.filter((h) => h.restUzs);
  const one = open.length === 1 ? open[0] : undefined;
  return {
    title: `Yana ${formatMoney(restUzs)} qoldi`,
    sub: one ? `${day(one.start)} – ${day(one.end)} uchun ${formatMoney(one.amountUzs)} toʻlangan` : "Oylik toʻlovning bir qismi toʻlangan",
  };
}

/** Muddati o'tgan bo'lsa ham eski oydan qolgani alohida aytiladi: ikki son aralashib ketmasin */
export const alsoRest = (restUzs: number | undefined) => (restUzs ? `Oldingi oydan yana ${formatMoney(restUzs)} qolgan` : null);
