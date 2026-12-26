import { debtMonths, type StudentDebt } from "@onatili/shared";
import { type PayStudent, payStateOf } from "../billing/offline-state";

/** Karta tepasidagi «… so'm to'lashi kerak». Summa To'lovlar tahlilidagi bilan bir xil: oylik narx × qarz oylari */
export function studentDebt(s: PayStudent, feeUzs: number | null): StudentDebt | null {
  const p = payStateOf(s, feeUzs);
  if (p.state !== "DEBTOR" && p.state !== "DUE") return null;
  return { state: p.state, amountUzs: feeUzs ? feeUzs * debtMonths(p.days) : null, coveredUntil: p.coveredUntil, startedOn: p.startedOn };
}
