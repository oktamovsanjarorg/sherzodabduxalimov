import {
  addMonths,
  type DateRange,
  formatSum,
  isWholeMonths,
  monthBounds,
  monthOfYmd,
  monthPart,
  type PaymentInsights,
  rangeIncome,
  rangeMonths,
} from "@onatili/shared";
import type { loadMoney } from "../billing/month-income";

type Money = Awaited<ReturnType<typeof loadMoney>>;

/** Oy uchun kutilgan summa: o'sha oyda o'qigan (yoki shu oyga to'lagan) har o'quvchining narxi */
export interface FeeRow {
  id: string;
  fee: number | null;
  /** Birinchi oyi: boshlagan yoki ro'yxatga kiritilgan */
  since: string;
}
export const expectedIn = (rows: FeeRow[], paid: Set<string>, month: string) =>
  rows.reduce((t, s) => t + (s.since <= month || paid.has(`${s.id} ${month}`) ? (s.fee ?? 0) : 0), 0);

/** Bitta oy tanlansa taqqoslash uchun undan oldingi 3 oy, uzunroq davrda davrning o'z oylari */
export function historyMonths(range: DateRange): string[] {
  const months = rangeMonths(range);
  const first = months[0] ?? monthOfYmd(range.to);
  return months.length > 1 ? months : [3, 2, 1].map((k) => monthOfYmd(addMonths(`${first}-01`, -k)));
}

export function loadHistory(range: DateRange, today: string, rows: FeeRow[], paid: Set<string>, money: Money): PaymentInsights["history"] {
  const several = rangeMonths(range).length > 1;
  return historyMonths(range).map((m) => {
    const { start, end } = monthBounds(m);
    const part = several ? monthPart(range, m) : { from: start, to: end };
    const got = rangeIncome(part, money.groups, money.app);
    // Oyning bir qismi tanlansa «qancha kutilgan»ni aytib bo'lmaydi: oylik butun oy uchun
    return { month: m, expectedUzs: isWholeMonths(part, today) ? expectedIn(rows, paid, m) : null, collectedUzs: got.groupsUzs, left: got.left };
  });
}

/** Oldingi oylarda kutilganning qancha qismi undirilgan (hozir guruhda yo'qlarning puli kirmaydi). Ma'lumot bo'lmasa null */
export function paidShare(history: PaymentInsights["history"]): number | null {
  const known = history.filter((h) => h.expectedUzs);
  const sum = (f: (h: (typeof known)[number]) => number) => known.reduce((t, h) => t + f(h), 0);
  return known.length ? Math.min(1, sum((h) => h.collectedUzs - h.left.amountUzs) / sum((h) => h.expectedUzs ?? 0)) : null;
}

/** Oy oxirigacha qancha tushadi: hozirgi tushum + kutilayotgan cheklar + qolgan qarzning odatdagi undirilish ulushi */
export function endOfMonth(d: { isCurrent: boolean; collectedUzs: number; pendingUzs: number; leftUzs: number; rate: number | null; feeMissing: number }) {
  const rate = d.rate ?? 0.8;
  const endOfMonthUzs = d.isCurrent ? Math.round(d.collectedUzs + d.pendingUzs + d.leftUzs * rate) : d.collectedUzs;
  const basis = d.isCurrent
    ? `Shu oy uchun toʻlangan ${formatSum(d.collectedUzs)} soʻm + kutilayotgan cheklar ${formatSum(d.pendingUzs)} soʻm + guruhlar qarzining ${Math.round(rate * 100)}% i (${d.rate === null ? "taxminiy ulush: oldingi oylar maʼlumoti yoʻq" : "oxirgi 3 oyda shuncha undirilgan"})`
    : "Oʻtgan oy: shu oy uchun toʻlangan summa";
  return {
    endOfMonthUzs,
    basis: d.feeMissing ? `${basis}. Diqqat: ${d.feeMissing} oʻquvchining guruhida oylik summa kiritilmagan — ular hisobga olinmadi` : basis,
  };
}
