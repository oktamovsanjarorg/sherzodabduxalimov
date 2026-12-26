import { addDays, tashkentToday } from "@onatili/shared";

const MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];
const WEEKDAYS = ["Yakshanba", "Dushanba", "Seshanba", "Chorshanba", "Payshanba", "Juma", "Shanba"];

/** 2026-12-16 -> «16-dekabr» */
export const dayMonth = (ymd: string) => `${Number(ymd.slice(8, 10))}-${MONTHS[Number(ymd.slice(5, 7)) - 1]}`;

/** 2026-12-16 -> «Chorshanba, 16-dekabr» */
export const weekdayDate = (ymd: string) => `${WEEKDAYS[new Date(`${ymd}T00:00:00Z`).getUTCDay()]}, ${dayMonth(ymd)}`;

/** Vaqt (ISO) Toshkent boʻyicha qaysi kunga toʻgʻri keladi */
export const ymdOfIso = (iso: string) => tashkentToday(Date.parse(iso));

/** Bugun yoki kecha boʻlsa shu soʻz, aks holda null. today: Toshkent sanasi (serverdan) */
export function nearDay(ymd: string, today: string): "bugun" | "kecha" | null {
  if (ymd === today) return "bugun";
  return ymd === addDays(today, -1) ? "kecha" : null;
}

/** «bugun», «kecha» yoki «16-dekabr» */
export const dayWord = (ymd: string, today: string) => nearDay(ymd, today) ?? dayMonth(ymd);

/** 2026-12-18 -> «juma» */
export const weekdayName = (ymd: string) => (WEEKDAYS[new Date(`${ymd}T00:00:00Z`).getUTCDay()] ?? "").toLowerCase();

/** «2026-12-18» yoki «2026-12» -> «Dekabr» */
export const fmtMonth = (ym: string) => {
  const m = MONTHS[Number(ym.slice(5, 7)) - 1] ?? "";
  return m.charAt(0).toUpperCase() + m.slice(1);
};

const WEEKDAYS_SHORT = ["Yak", "Du", "Se", "Chor", "Pay", "Ju", "Shan"];

/** Tugmaga sigʻadigan yaqin kun: «Bugun», «Ertaga» yoki «Du, 28-dek» */
export function shortDay(ymd: string, today: string): string {
  if (ymd === today) return "Bugun";
  if (ymd === addDays(today, 1)) return "Ertaga";
  return `${WEEKDAYS_SHORT[new Date(`${ymd}T00:00:00Z`).getUTCDay()]}, ${Number(ymd.slice(8, 10))}-${(MONTHS[Number(ymd.slice(5, 7)) - 1] ?? "").slice(0, 3)}`;
}
