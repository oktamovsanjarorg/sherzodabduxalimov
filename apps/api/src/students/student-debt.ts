import { debtMonths, type StudentDebt } from "@onatili/shared";
import { type PayStudent, payStateOf } from "../billing/offline-state";

/** Karta tepasidagi «… so'm to'lashi kerak». Summa To'lovlar tahlilidagi bilan bir xil: oylik narx × qarz oylari + qolgani */
export function studentDebt(s: PayStudent, feeUzs: number | null): StudentDebt | null {
  const p = payStateOf(s, feeUzs);
  const { restUzs, coveredUntil, startedOn } = p;
  if (p.state === "DEBTOR" || p.state === "DUE")
    return { state: p.state, amountUzs: feeUzs ? feeUzs * debtMonths(p.days) + restUzs : null, coveredUntil, startedOn, restUzs };
  return restUzs ? { state: "REST", amountUzs: restUzs, coveredUntil, startedOn, restUzs } : null;
}
