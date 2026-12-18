// O'zbek lotin yozuvi: interfeys matnida oʻ, gʻ (U+02BB) va tutuq belgisi ʼ (U+02BC).
// Ma'lumot (ism, mavzu, o'quvchi matni) O'ZGARTIRILMAYDI: u qanday kiritilgan bo'lsa, shunday saqlanadi va ko'rsatiladi.
// Qidiruv va solishtirish ikkala yozuvni teng ko'radi: text-search.ts (searchNorm), name-match.ts.
// Manba kodidagi matnni ESLint tekshiradi va tuzatadi (eslint-rules/uz-text.mjs: qoida shu fayl bilan bir xil).

export const UZ_OKINA = "\u02BB";
export const UZ_TUTUQ = "\u02BC";

/** Apostrof o'rnida uchraydigan hamma belgi: ' ` ´ ‘ ’ ʻ ʼ (qidiruv va solishtirishda bittaga keltiriladi) */
export const UZ_APOSTROPHES = /['`\u00B4\u2018\u2019\u02BB\u02BC]/g;

const AFTER_OG = /(?<=[oOgG])['\u2019\u2018\u02BC](?=\p{L})/gu;
// So'z oxiridagi gʻ ro'yxat bilan: 'katalog' kabi qo'shtirnoq ichidagi so'zga tegmaslik uchun
const FINAL_G = /(?<=(?<!\p{L})(?:mabla|yoru|to|bo|so|yo|cho|qishlo|bulo|chiro|uru|ulu|tu|ti)g)['\u2019\u2018\u02BC](?!\p{L})/giu;
const BETWEEN = /(?<=\p{L})(?<![oOgG])['\u2019\u2018\u02BB](?=\p{L})/gu;

const convert = (s: string) => s.replace(AFTER_OG, UZ_OKINA).replace(FINAL_G, UZ_OKINA).replace(BETWEEN, UZ_TUTUQ);

/**
 * Interfeys matnini to'g'ri yozuvga keltiradi: `o'` -> `oʻ`, `g'` -> `gʻ`, `a'lo` -> `aʼlo`.
 * Faqat harflar orasidagi belgi almashadi; qo'shtirnoq o'rnidagi 'so'z' chetlari joyida qoladi.
 *
 * Ikki xil chaqiriladi:
 * - `uz(matn)`: butun satr (tashqaridan kelgan interfeys matni uchun);
 * - uz\`Salom, ${ism}!\`: faqat yozilgan qism o'zgaradi, qo'yilgan qiymat (ism, mavzu) aynan qoladi.
 */
export function uz(text: string): string;
export function uz(strings: TemplateStringsArray, ...values: unknown[]): string;
export function uz(text: string | TemplateStringsArray, ...values: unknown[]): string {
  if (typeof text === "string") return convert(text);
  return text.reduce((out, part, i) => out + convert(part) + (i < values.length ? String(values[i]) : ""), "");
}

/** Teskarisi: oʻ -> o', aʼlo -> a'lo. AI promptlari va eski yozuvdagi matn bilan solishtirish uchun */
export const uzAscii = (s: string) => s.replace(/[\u02BB\u02BC\u2018\u2019]/g, "'");
