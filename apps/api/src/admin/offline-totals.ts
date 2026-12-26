import { debtMonths, type OfflinePayState, type PartialMonth, type PaymentInsights } from "@onatili/shared";

interface Row {
  id: string;
  groupId: string | null;
  fee: number | null;
  pay: { state: OfflinePayState; days: number; restUzs: number; partials: PartialMonth[] };
}
interface GroupFee {
  id: string;
  name: string;
  monthlyFeeUzs: number | null;
}
interface Sums<R extends Row> {
  /** Shu o'quvchilardan davr oylari uchun kutilgan summa */
  expected: (rows: R[]) => number;
  /** Davr puli (To'lovlar bilan bir xil qoida) */
  collected: { studentId?: string; amountUzs: number }[];
  /** Summasiz «to'ladi» deb yozilganlar */
  noAmount: { studentId: string }[];
}

/** Qarz: o'quvchining narxi × to'lanmagan oylar + qisman to'langan oylardan qolgani */
export const debtOf = (s: Row) => (s.pay.state === "DEBTOR" ? (s.fee ?? 0) * debtMonths(s.pay.days) : 0) + s.pay.restUzs;
/** Muddati bor, lekin qaysidir oyning bir qismi to'lanmagan (To'lovlardagi «Qisman») */
export const isPartial = (r: Row) => r.pay.state === "PAID" && r.pay.partials.length > 0;

const count = (rows: Row[], ...st: OfflinePayState[]) => rows.filter((r) => st.includes(r.pay.state)).length;
const total = <T>(xs: T[], f: (x: T) => number) => xs.reduce((t, x) => t + f(x), 0);

/** Offline guruhlar bo'yicha yig'indi: kim qaysi holatda, davr uchun kutilgan va to'langan summa, qarz */
export function offlineTotals<R extends Row>(groups: GroupFee[], rows: R[], sums: Sums<R>): PaymentInsights["offline"] {
  const got = (ids: Set<string>) => total(sums.collected, (x) => (x.studentId && ids.has(x.studentId) ? x.amountUzs : 0));
  const sumOf = (some: R[]) => ({ collectedUzs: got(new Set(some.map((s) => s.id))), debtUzs: total(some, debtOf) });
  const list = groups.map((g) => {
    const mine = rows.filter((s) => s.groupId === g.id);
    return {
      groupId: g.id,
      name: g.name,
      feeUzs: g.monthlyFeeUzs,
      students: mine.length,
      paid: count(mine, "PAID") - mine.filter(isPartial).length,
      partial: mine.filter(isPartial).length,
      debtors: count(mine, "DEBTOR"),
      waiting: count(mine, "NEW", "DUE"),
      free: count(mine, "FREE"),
      expectedUzs: sums.expected(mine),
      ...sumOf(mine),
    };
  });
  const waiting = rows.filter((r) => r.pay.state === "NEW" || r.pay.state === "DUE");
  const free = new Set(rows.filter((r) => r.pay.state === "FREE").map((r) => r.id));
  return {
    groups: list.filter((g) => g.students > 0),
    students: rows.length,
    paid: count(rows, "PAID") - rows.filter(isPartial).length,
    partial: rows.filter(isPartial).length,
    debtors: count(rows, "DEBTOR"),
    waiting: count(rows, "NEW", "DUE"),
    free: free.size,
    noStart: count(rows, "NO_START"),
    expectedUzs: total(list, (g) => g.expectedUzs),
    collectedUzs: total(list, (g) => g.collectedUzs),
    debtUzs: total(rows, debtOf),
    byState: {
      paid: sumOf(rows.filter((r) => r.pay.state === "PAID" && !isPartial(r))),
      partial: sumOf(rows.filter(isPartial)),
      waiting: sumOf(waiting),
      debtors: sumOf(rows.filter((r) => r.pay.state === "DEBTOR")),
    },
    waitingUzs: total(waiting, (r) => r.fee ?? 0),
    feeMissing: rows.filter((s) => s.fee === null).length,
    paidNoAmount: sums.noAmount.filter((x) => !free.has(x.studentId)).length,
  };
}
