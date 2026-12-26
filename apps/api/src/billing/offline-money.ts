import type { Prisma } from "@onatili/db";
import { restOf, type PartialMonth, type PayRest, type RestKind } from "@onatili/shared";
import { effective, type PayRecord, ymdOf } from "./offline-period";

interface Part {
  amountUzs: number;
  paidOn: Date;
  note: string | null;
  createdAt: Date;
}
/** Qoldiqni hisoblash uchun to'lov yozuvidan kerakli ustunlar */
export interface MoneyRecord extends PayRecord {
  amountUzs: number;
  note: string | null;
  priceUzs: number | null;
  rest: RestKind | null;
  parts?: Part[];
}

export const moneySelect = {
  month: true,
  periodStart: true,
  periodEnd: true,
  paidOn: true,
  createdAt: true,
  amountUzs: true,
  note: true,
  priceUzs: true,
  rest: true,
  parts: { orderBy: [{ paidOn: "asc" }, { createdAt: "asc" }], select: { amountUzs: true, paidOn: true, note: true, createdAt: true } },
} satisfies Prisma.OfflinePaymentSelect;

/** Shu oy uchun olingan har bir pul: qancha va qachon. Bo'lib berilmagan bo'lsa bitta */
export const moneyParts = (
  p: PayRecord & { amountUzs: number; note: string | null; parts?: Part[] },
): { amountUzs: number; paidOn: string; note: string | null; at: Date }[] =>
  p.parts?.length
    ? p.parts.map((x) => ({ amountUzs: x.amountUzs, paidOn: ymdOf(x.paidOn), note: x.note, at: x.createdAt }))
    : [{ amountUzs: p.amountUzs, paidOn: effective(p).paidOn, note: p.note, at: p.createdAt }];

/** Oxirgi pul yozilgan payt: va'da shundan keyin bajarilgan hisoblanadi */
export const lastMoneyAt = (p: { createdAt: Date; parts?: { createdAt: Date }[] }) =>
  (p.parts ?? []).reduce((a, x) => (x.createdAt > a ? x.createdAt : a), p.createdAt);

export function paymentRest(p: MoneyRecord, feeUzs: number | null): PayRest | null {
  const { start, end } = effective(p);
  return restOf({ amountUzs: p.amountUzs, priceUzs: p.priceUzs, rest: p.rest, note: p.note, start, end }, feeUzs);
}

/** Bir qismi to'langan oylar, eng eskisi birinchi */
export const partialMonths = (pays: readonly MoneyRecord[], feeUzs: number | null): PartialMonth[] =>
  pays
    .flatMap((p) => {
      const rest = paymentRest(p, feeUzs);
      if (!rest) return [];
      const { start, end } = effective(p);
      const money = moneyParts(p).map((x) => ({ amountUzs: x.amountUzs, paidOn: x.paidOn }));
      return [{ ...rest, month: p.month, start, end, paidUzs: p.amountUzs, paidOn: money.at(-1)?.paidOn ?? start, money }];
    })
    .sort((a, b) => a.start.localeCompare(b.start));
