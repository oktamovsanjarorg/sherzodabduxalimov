import { UZ_APOSTROPHES } from "./uz";

// Ro'yxatlarda qidiruv: ism, @username, telefon va boshqa matnlar bo'yicha bir xil qoida (admin va API)

/**
 * Katta-kichik harf, apostrof turlari (o' / o‘ / oʻ, a'lo / aʼlo) va @ farq qilmasin.
 * Interfeys oʻ bilan yoziladi, ma'lumot (ism, mavzu) esa kim qanday kiritgan bo'lsa shunday: ikkalasi teng topiladi.
 */
export const searchNorm = (s: string) => s.toLowerCase().replace(UZ_APOSTROPHES, "'").replace(/@/g, "").replace(/\s+/g, " ").trim();

/**
 * q bo'sh bo'lsa — true. Aks holda q ning har bir so'zi maydonlardan birida bo'lishi kerak
 * ("ali val" -> "Valiyev Ali" topiladi). Kamida 3 ta raqam bo'lsa, telefon raqamlari bo'yicha ham solishtiradi.
 */
export function matchesSearch(q: string, ...fields: (string | number | null | undefined)[]): boolean {
  const n = searchNorm(q);
  if (!n) return true;
  const text = fields
    .filter((f) => f !== null && f !== undefined && f !== "")
    .map((f) => searchNorm(String(f)))
    .join(" ");
  if (n.split(" ").every((w) => text.includes(w))) return true;
  const digits = q.replace(/\D/g, "");
  return digits.length >= 3 && text.replace(/\D/g, "").includes(digits);
}
