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
  PAID: "Toʻlagan",
  NEW: "Yangi",
  DUE: "Muddati keldi",
  DEBTOR: "Qarzdor",
  NO_START: "Sanasi yoʻq",
};

export interface PayStateInput {
  /** Oxirgi to'langan davr oxiri (YYYY-MM-DD); hech to'lamagan bo'lsa null */
  coveredUntil: string | null;
  /** Oxirgi to'langan davrdan keyingi sana bo'lsa (arxivdan qaytgan), hisob shundan yuradi */
  startedOn: string | null;
  /** O'quvchining amaldagi oylik narxi: 0 — bepul, null — noma'lum */
  feeUzs: number | null;
}

/** days: to'lov kunidan (oldingi davr oxiri yoki o'qishni boshlagan kun) beri o'tgan kun; PAID, FREE, NO_START'da 0 */
export function offlinePayState(s: PayStateInput, ref: string): { state: OfflinePayState; days: number } {
  if (s.feeUzs === 0) return { state: "FREE", days: 0 };
  if (s.coveredUntil && s.coveredUntil >= ref) return { state: "PAID", days: 0 };
  const restarted = !!s.coveredUntil && !!s.startedOn && s.startedOn > s.coveredUntil;
  const from = restarted ? s.startedOn : (s.coveredUntil ?? s.startedOn);
  if (!from) return { state: "NO_START", days: 0 };
  const days = Math.max(0, daysBetween(from, ref));
  if (days > PAY_GRACE_DAYS) return { state: "DEBTOR", days };
  return { state: s.coveredUntil && !restarted ? "DUE" : "NEW", days };
}

/** Oxirgi va'da: qaysi kuni to'laydi. broken: kuni o'tgan, pul kelmagan */
export interface PaymentPromise {
  date: string;
  broken: boolean;
}

type PromiseRow = { state: OfflinePayState; promise: PaymentPromise | null };
type PartialRow = PromiseRow & { partials?: readonly { restUzs: number; confirmed: boolean }[] };
/** To'lovlar ro'yxatidagi bo'lim. Va'dasi ochiq turgan o'quvchi qarzdorlar orasida emas, va'dasini buzgani esa qarzdor.
 * PARTIAL: muddati bor, lekin qaysidir oyning bir qismi to'lanmagan */
export type LedgerBucket = "DEBTOR" | "PROMISED" | "WAITING" | "NO_START" | "PARTIAL" | "PAID" | "FREE";

export function ledgerBucket(r: PartialRow): LedgerBucket {
  if (r.state === "PAID" && r.partials?.length) return "PARTIAL";
  if (r.state === "PAID" || r.state === "FREE") return r.state;
  if (r.promise) return r.promise.broken ? "DEBTOR" : "PROMISED";
  return r.state === "NEW" || r.state === "DUE" ? "WAITING" : r.state;
}

/** Bot eslatmasi kimga boradi: qarzdor, va'da qilgan kuni hali kelmaganlardan tashqari (muhlat ichidagiga ham bormaydi) */
export const canRemind = (r: PromiseRow) => r.state === "DEBTOR" && (!r.promise || r.promise.broken);

/** Eslatma oynasi: qarzdorlar va qolgan puli kutilayotganlar. Ustoz aytmagan eski qoldiqqa eslatma bormaydi */
export const canRemindRest = (r: PartialRow) => canRemind(r) || (r.state === "PAID" && !!r.partials?.some((x) => x.confirmed));

/**
 * Qarz necha oylik. Keyingi oy ham birinchisi kabi muhlatdan keyin qo'shiladi: aks holda yangi oyi kecha boshlangan o'quvchi
 * bir kunda ikki oylik qarzdor bo'lib qoladi.
 */
export const debtMonths = (days: number) => Math.max(1, Math.ceil((days - PAY_GRACE_DAYS) / 31));
