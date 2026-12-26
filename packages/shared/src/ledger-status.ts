import type { OfflineLedgerRow } from "./billing-types";
import { dayWith, MONTHS_UZ } from "./format";
import { daysBetween } from "./period";
import { debtMonths, ledgerBucket, type LedgerBucket } from "./offline-status";

type StatusRow = Pick<OfflineLedgerRow, "state" | "promise" | "coveredUntil" | "startedOn">;
export type StatusTone = "bad" | "warn" | "ok" | "mute";

/** «31-oktabrdan qarzdor, 56 kun»: To'lovlar, o'quvchi kartasi, «Toʻlamadi» oynasi va Excel'da bir xil. «56 kun» bo'linmaydi */
export function debtSince(from: string, today: string): string {
  const days = daysBetween(from, today);
  return days > 0 ? `${dayWith(from, "dan", today)} qarzdor, ${days}\u00a0kun` : "Bugundan qarzdor";
}

/** To'lovlar ro'yxatidagi bitta gap: «10-dekabrdan qarzdor, 16 kun», «28-dekabrda toʻlaydi», «24-dekabrda toʻlamadi» */
export function ledgerStatus(r: StatusRow, today: string): { text: string; tone: StatusTone } {
  if (r.promise && r.state !== "PAID" && r.state !== "FREE")
    return r.promise.broken
      ? { text: `${dayWith(r.promise.date, "da", today)} toʻlamadi`, tone: "bad" }
      : { text: `${dayWith(r.promise.date, "da", today)} toʻlaydi`, tone: "warn" };
  const from = r.coveredUntil ?? r.startedOn;
  if (r.state === "FREE") return { text: "Bepul oʻqiydi", tone: "mute" };
  if (!from || r.state === "NO_START") return { text: "Boshlagan sanasi yoʻq", tone: "warn" };
  if (r.state === "PAID") return { text: `${dayWith(from, "gacha", today)} toʻlagan`, tone: "ok" };
  if (r.state === "DEBTOR") return { text: debtSince(from, today), tone: "bad" };
  if (r.state === "DUE") return { text: `Muddati ${dayWith(from, "da", today)} tugagan`, tone: "warn" };
  return { text: `${dayWith(from, "da", today)} ${from > today ? "boshlaydi" : "boshlagan"}`, tone: "mute" };
}

/** Qancha to'lamagan: bir oylik bo'lsa oy nomi bilan, ko'p bo'lsa oylar soni bilan (qarz hisobi debtMonths bilan bir xil) */
export function owedLabel(r: Pick<OfflineLedgerRow, "days" | "nextPeriodStart">): { what: string; months: number } {
  const months = debtMonths(r.days);
  const name = MONTHS_UZ[Number(r.nextPeriodStart.slice(5, 7)) - 1] ?? "";
  return { months, what: months > 1 ? `${months} oy uchun` : `${name.charAt(0).toUpperCase()}${name.slice(1)} uchun` };
}

/** «Hamma guruh»da har o'quvchi bir marta: guruh almashtirgan o'quvchi oldingi guruhida ham (to'lagani uchun) chiqadi, hozirgisi qoladi */
export function onePerStudent<T extends Pick<OfflineLedgerRow, "studentId" | "inGroup">>(rows: T[]): T[] {
  const kept = new Map<string, T>();
  for (const r of rows) if (r.inGroup || !kept.has(r.studentId)) kept.set(r.studentId, r);
  return [...kept.values()];
}

const ORDER: LedgerBucket[] = ["DEBTOR", "PROMISED", "NO_START", "WAITING", "PARTIAL", "PAID", "FREE"];
type SortRow = Pick<OfflineLedgerRow, "state" | "promise" | "days" | "name"> & Partial<Pick<OfflineLedgerRow, "partials">>;

/** Qarzdorlar tepada, ular ichida va'dasini buzganlar birinchi, keyin eng uzoq kechikkani; va'da berganlar kuni bo'yicha */
export function byUrgency(a: SortRow, b: SortRow): number {
  const [x, y] = [ledgerBucket(a), ledgerBucket(b)];
  if (x !== y) return ORDER.indexOf(x) - ORDER.indexOf(y);
  if (x === "PROMISED") return (a.promise?.date ?? "").localeCompare(b.promise?.date ?? "") || a.name.localeCompare(b.name);
  return Number(!!b.promise?.broken) - Number(!!a.promise?.broken) || b.days - a.days || a.name.localeCompare(b.name);
}
