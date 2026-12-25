import { formatSum, monthLabel } from "./billing-types";
import { tashkentToday } from "./period";
import type { TodayPayment } from "./today-types";
import type { Me } from "./api-types";

type Student = Pick<Me, "offlineGroup" | "subscription" | "accessMode">;

/** 2027-01-10 -> «10-yanvargacha» */
const untilDay = (ymd: string) => `${Number(ymd.slice(8, 10))}-${monthLabel(ymd).split(" ")[0]}gacha`;

/** Profil tepasida ism ostidagi qator. «Obuna olinmagan» faqat guruhi ham, obunasi ham yo'q o'quvchida */
export function profileSub(me: Student): string {
  // Guruh nomida «guruh» so'zi bo'lishi mumkin («2-GURUH»): takrorlanmaydi
  if (me.offlineGroup) return /guruh/i.test(me.offlineGroup.name) ? me.offlineGroup.name : `${me.offlineGroup.name} guruhi`;
  if (me.subscription || me.accessMode === "FREE") return "Online oʻquvchi";
  return "Obuna olinmagan";
}

export interface PayLine {
  text: string;
  /** warn: muddati keldi (muhlat ichida); bad: kechikkan */
  tone: "plain" | "warn" | "bad";
}

const plain = (text: string): PayLine => ({ text, tone: "plain" });

/** Guruh o'quvchisi: holat serverdagi yagona qoidadan (offlinePayState) */
function groupLine(p: Pick<TodayPayment, "state" | "feeUzs" | "coveredUntil">): PayLine {
  if (p.state === "FREE") return plain("Bepul oʻqiysiz");
  if (p.state === "PAID" && p.coveredUntil) return plain(`${untilDay(p.coveredUntil)} toʻlangan`);
  if (p.state === "DUE" || p.state === "DEBTOR") {
    const text = p.feeUzs ? `${formatSum(p.feeUzs)} soʻm toʻlashingiz kerak` : "Oylik toʻlovni toʻlashingiz kerak";
    return { text, tone: p.state === "DEBTOR" ? "bad" : "warn" };
  }
  // NEW, NO_START: ustoz to'lovni hali kiritmagan bo'lishi mumkin, qarz deyilmaydi
  return plain("Toʻlov hali kiritilmagan");
}

/**
 * Profildagi «Toʻlov» qatori. payment — GET /me/today dagi holat (hali kelmagan bo'lsa undefined);
 * receiptPending — yuborilgan chek tekshirilmoqda: ikkinchi marta to'lashga undalmaydi.
 */
export function profilePayLine(
  me: Student,
  payment: Pick<TodayPayment, "state" | "feeUzs" | "coveredUntil"> | null | undefined,
  receiptPending: boolean,
): PayLine {
  if (receiptPending) return plain("Chekingiz tekshirilmoqda");
  if (payment) return groupLine(payment);
  if (me.offlineGroup) return plain("Oylik toʻlov holati");
  if (me.subscription) return plain(`Obuna ${untilDay(tashkentToday(Date.parse(me.subscription.endsAt)))} toʻlangan`);
  if (me.accessMode === "FREE") return plain("Ustoz siz uchun bepul ochgan");
  if (me.accessMode === "CLOSED") return { text: "Ustoz kirishni vaqtincha yopgan", tone: "bad" };
  return plain("Tariflar va obuna olish");
}
