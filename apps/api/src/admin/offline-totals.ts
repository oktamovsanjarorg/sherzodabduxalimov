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
interface Pay {
  studentId: string;
  month: string;
  amountUzs: number;
}

/** Qarz: o'quvchining narxi × to'lanmagan oylar + qisman to'langan oylardan qolgani */
export const debtOf = (s: Row) => (s.pay.state === "DEBTOR" ? (s.fee ?? 0) * debtMonths(s.pay.days) : 0) + s.pay.restUzs;
/** Muddati bor, lekin qaysidir oyning bir qismi to'lanmagan (To'lovlardagi «Qisman») */
export const isPartial = (r: Row) => r.pay.state === "PAID" && r.pay.partials.length > 0;

const count = (rows: Row[], ...st: OfflinePayState[]) => rows.filter((r) => st.includes(r.pay.state)).length;
const total = <T>(xs: T[], f: (x: T) => number) => xs.reduce((t, x) => t + f(x), 0);

/** Offline guruhlar bo'yicha yig'indi: kim qaysi holatda, shu oy davrlari uchun kutilgan va to'langan summa, qarz */
export function offlineTotals(groups: GroupFee[], rows: Row[], pays: Pay[], month: string): PaymentInsights["offline"] {
  const ofMonth = pays.filter((x) => x.month === month);
  const list = groups.map((g) => {
    const mine = rows.filter((s) => s.groupId === g.id);
    const ids = new Set(mine.map((s) => s.id));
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
      expectedUzs: total(mine, (s) => s.fee ?? 0),
      collectedUzs: total(ofMonth, (x) => (ids.has(x.studentId) ? x.amountUzs : 0)),
    };
  });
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
    feeMissing: rows.filter((s) => s.fee === null).length,
    paidNoAmount: ofMonth.filter((x) => x.amountUzs === 0 && !free.has(x.studentId)).length,
  };
}
