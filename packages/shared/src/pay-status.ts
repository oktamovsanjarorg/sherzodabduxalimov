import { formatSum, type MyOfflineBilling, type PaidPeriod } from "./billing-types";
import { alsoRest, restText } from "./pay-rest";
import { addDays } from "./period";

const MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];
/** 2026-12-10 -> «10-dekabr» */
const day = (ymd: string) => `${Number(ymd.slice(8, 10))}-${MONTHS[Number(ymd.slice(5, 7)) - 1]}`;

export interface PayStatusText {
  /** bad: muddati oʻtgan; warn: muddati oʻtgan, lekin muhlat ichida; ok: toʻlangan yoki bepul; none: maʼlumot yoʻq */
  tone: "bad" | "warn" | "ok" | "none";
  title: string;
  sub: string;
}

/** Oldindan toʻlangan (hali boshlanmagan) davrlar ham hisobga olinadi: ular uzluksiz davom etsa, sana suriladi */
export function paidThrough(coveredUntil: string, history: readonly Pick<PaidPeriod, "start" | "end">[]): string {
  return [...history]
    .sort((a, b) => a.start.localeCompare(b.start))
    .reduce((until, p) => (p.end > until && p.start <= addDays(until, 1) ? p.end : until), coveredUntil);
}

/** Guruh oʻquvchisining «Toʻlov» sahifasi tepasidagi yozuv. Holatni server hisoblaydi, bu yerda faqat matn */
export function payStatusText(o: Pick<MyOfflineBilling, "monthlyFeeUzs" | "payment" | "history">): PayStatusText | null {
  if (o.monthlyFeeUzs === 0) return { tone: "ok", title: "Siz bepul oʻqiysiz", sub: "Oylik toʻlov kerak emas" };
  const p = o.payment;
  if (!p) return null;
  if (p.level === "overdue" || p.level === "due") {
    const due = p.coveredUntil ? `Toʻlov muddati ${day(p.coveredUntil)}da tugagan` : "Toʻlov muddati oʻtib ketgan";
    return {
      tone: p.level === "overdue" ? "bad" : "warn",
      title: o.monthlyFeeUzs ? `${formatSum(o.monthlyFeeUzs)} soʻm toʻlashingiz kerak` : "Oylik toʻlovni toʻlashingiz kerak",
      sub: [due, alsoRest(p.restUzs)].filter(Boolean).join(". "),
    };
  }
  if (p.restUzs) return { tone: "warn", ...restText(p.restUzs, o.history) };
  if (p.state === "PAID" && p.coveredUntil) {
    const until = paidThrough(p.coveredUntil, o.history ?? []);
    return { tone: "ok", title: `${day(until)}gacha toʻlangan`, sub: `Keyingi toʻlov kuni: ${day(addDays(until, 1))}` };
  }
  return { tone: "none", title: "Toʻlov hali kiritilmagan", sub: "Toʻlaganingizni ustoz belgilagach, shu yerda chiqadi" };
}

/** «Rasm xira.» -> «rasm xira»: gap ichida turadi. Qisqartma (AI, PDF) oʻzgarmaydi */
export function reasonText(note: string | null): string | null {
  const t = note?.trim().replace(/[.\s]+$/, "");
  if (!t) return null;
  return /^\p{Lu}(?!\p{Lu})/u.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t;
}

const REVOKED = /^Bekor qilindi:?\s*/i;
const BLURRY = /xira|tiniq|rasm|koʻrin|ko['‘’ʼ`]rin|oʻqil|o['‘’ʼ`]qil/i;

/** Chek rad etilgani (yoki tasdiqlangan toʻlov bekor qilingani) va endi nima qilish kerakligi */
export function rejectedText(note: string | null): { title: string; sub: string } {
  const revoked = !!note && REVOKED.test(note);
  const why = reasonText(revoked ? note.replace(REVOKED, "") : note);
  const tail = why ? `: ${why}.` : ".";
  if (revoked) return { title: `Toʻlovingiz bekor qilindi${tail}`, sub: "Savolingiz boʻlsa, ustozga yozing." };
  // Sabab rasmda boʻlmasa (masalan, summa kam), «tiniqroq rasm» deyish chalgʻitadi
  return {
    title: `Chekingiz qabul qilinmadi${tail}`,
    sub: !why || BLURRY.test(why) ? "Tiniqroq rasm bilan qayta yuboring." : "Tekshirib, chekni qayta yuboring.",
  };
}
