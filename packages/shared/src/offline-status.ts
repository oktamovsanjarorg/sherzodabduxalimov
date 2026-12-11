import { daysBetween } from "./period";

/** Davr boshlangach (yoki tugagach) shuncha kun muhlat: shundan keyingina «qarzdor». Ustoz qarori, 2026-12-11 */
export const PAY_GRACE_DAYS = 5;

/**
 * Offline o'quvchining to'lov holati. Hamma ekran (To'lovlar, Tahlil, Statistika, o'quvchilar, ota-ona, eslatma) shu bitta qoidadan oladi:
 * - FREE: bepul o'qiydi (oylik narxi 0)
 * - PAID: bugun to'langan davr ichida
 * - NEW: hali to'lamagan, boshlaganiga muhlatdan oshmagan
 * - DUE: oldingi davri tugagan, muhlat ichida
 * - DEBTOR: muhlat ham o'tgan
 * - NO_START: boshlagan sanasi ham, to'lovi ham yo'q: qarzini hisoblab bo'lmaydi
 */
export type OfflinePayState = "FREE" | "PAID" | "NEW" | "DUE" | "DEBTOR" | "NO_START";

export const PAY_STATE_LABELS: Record<OfflinePayState, string> = {
  FREE: "Bepul",
  PAID: "To'lagan",
  NEW: "Yangi",
  DUE: "Muddati keldi",
  DEBTOR: "Qarzdor",
  NO_START: "Sanasi yo'q",
};

export interface PayStateInput {
  /** Oxirgi to'langan davr oxiri (YYYY-MM-DD); hech to'lamagan bo'lsa null */
  coveredUntil: string | null;
  startedOn: string | null;
  /** O'quvchining amaldagi oylik narxi: 0 — bepul, null — noma'lum */
  feeUzs: number | null;
}

/** days: to'lov kunidan (oldingi davr oxiri yoki o'qishni boshlagan kun) beri o'tgan kun; PAID, FREE, NO_START'da 0 */
export function offlinePayState(s: PayStateInput, ref: string): { state: OfflinePayState; days: number } {
  if (s.feeUzs === 0) return { state: "FREE", days: 0 };
  if (s.coveredUntil && s.coveredUntil >= ref) return { state: "PAID", days: 0 };
  const from = s.coveredUntil ?? s.startedOn;
  if (!from) return { state: "NO_START", days: 0 };
  const days = Math.max(0, daysBetween(from, ref));
  if (days > PAY_GRACE_DAYS) return { state: "DEBTOR", days };
  return { state: s.coveredUntil ? "DUE" : "NEW", days };
}

/** Qarz necha oylik: 31 kungacha 1 oy, keyin har oyga bittadan */
export const debtMonths = (days: number) => Math.max(1, Math.ceil(days / 31));
