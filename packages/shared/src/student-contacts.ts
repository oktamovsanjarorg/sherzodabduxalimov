import { z } from "zod";

// ===================== Ota-ona raqamlari (ustoz qo'lda yoki ro'yxat bilan kiritadi) =====================

/** «Ota-ona»: ro'yxatda kimniki ekani yozilmagan raqam */
export const CONTACT_RELATIONS = ["Otasi", "Onasi", "Ota-ona", "Boshqa"] as const;
export type ContactRelation = (typeof CONTACT_RELATIONS)[number];
export const MAX_CONTACTS = 5;

const optionalName = z
  .string()
  .trim()
  .max(120)
  .nullish()
  .transform((v) => v || null);

export const studentContactInput = z.object({
  relation: z.enum(CONTACT_RELATIONS),
  name: optionalName,
  phone: z
    .string()
    .trim()
    .max(30)
    .refine((v) => v.replace(/\D/g, "").length >= 9, "Ota-ona raqamini toʻliq yozing (masalan, 90 123 45 67)"),
});
export type StudentContactInput = z.infer<typeof studentContactInput>;

/** Telefonlarni solishtirish: oxirgi 9 raqam (998 bilan va usiz yozilganlar bir xil) */
export const phoneKey = (p: string | null | undefined) => (p ?? "").replace(/\D/g, "").slice(-9);

export const contactsPreviewInput = z
  .object({
    text: z.string().max(100_000).optional(),
    file: z.object({ fileName: z.string().max(200), base64: z.string().min(1).max(1_000_000) }).optional(),
    /** Faqat shu guruhdan qidirish (bir xil ismlar kamayadi) */
    groupId: z.string().max(40).nullish(),
  })
  .refine((d) => d.file || d.text?.trim(), { message: "Roʻyxat boʻsh" });
export type ContactsPreviewInput = z.infer<typeof contactsPreviewInput>;

export const contactsBulkInput = z.object({
  items: z
    .array(z.object({ studentId: z.string().min(1).max(40), contacts: z.array(studentContactInput).min(1).max(MAX_CONTACTS) }))
    .min(1)
    .max(1000),
});
export type ContactsBulkInput = z.infer<typeof contactsBulkInput>;

export interface PhoneRow {
  /** Ro'yxatdagi asl qator: topilmasa, tuzatib qayta yuborish uchun */
  line: string;
  name: string;
  phones: { relation: ContactRelation; phone: string }[];
}
export interface ContactCandidate {
  studentId: string;
  name: string;
  groupName: string | null;
  /** O'quvchining o'z raqami: bir xil ismlilarni farqlash uchun */
  phone: string | null;
  /** Shu o'quvchiga qo'shiladigan yangi raqamlar soni (0: hammasi bor yoki o'quvchining o'ziniki) */
  fresh: number;
}
export interface ContactsPreview {
  rows: (PhoneRow & { sure: boolean; candidates: ContactCandidate[] })[];
  /** Ism yoki raqam topilmagan qatorlar */
  unread: string[];
}
export interface ContactsBulkResult {
  students: number;
  added: number;
  skipped: number;
}

// ---------------- Ro'yxatni o'qish ----------------

/** Ketma-ket raqamlarni telefonlarga ajratadi («901234567912345678» — ikkita raqam). Bo'lmasa null */
function chunk(d: string): string[] | null {
  if (!d) return [];
  for (const n of d.startsWith("998") ? [12, 9] : [9]) {
    if (d.length < n) continue;
    const rest = chunk(d.slice(n));
    if (rest) return [d.slice(0, n), ...rest];
  }
  return null;
}

const PHONE = /\+?\d[\d\s()-]{7,}\d/g;

/** Matn ichidagi telefonlar va ularning o'rni */
function findPhones(text: string): { phone: string; start: number; end: number }[] {
  return [...text.matchAll(PHONE)].flatMap((m) => {
    const digits = m[0].replace(/\D/g, "");
    const foreign = m[0].startsWith("+") && !digits.startsWith("998") && digits.length >= 10 && digits.length <= 15;
    const list = foreign ? [`+${digits}`] : (chunk(digits) ?? []);
    return list.map((phone) => ({ phone, start: m.index, end: m.index + m[0].length }));
  });
}

const MOTHER = /(?<!\p{L})(onasi|oyisi|ayasi|mamasi)(?!\p{L})/iu;
const FATHER = /(?<!\p{L})(otasi|dadasi|adasi|papasi)(?!\p{L})/iu;
const relationIn = (s: string): ContactRelation | null => (MOTHER.test(s) ? "Onasi" : FATHER.test(s) ? "Otasi" : null);
const clean = (s: string) =>
  s
    .replace(new RegExp(MOTHER, "giu"), " ")
    .replace(new RegExp(FATHER, "giu"), " ")
    .replace(/[^\p{L}\p{M}'’‘ʻʼ`. -]+/gu, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s.-]+|[\s.-]+$/g, "");

/** Excel katta sonni 9.98901234567E+11 ko'rinishida beradi */
const cellText = (c: string) => (/^\d(\.\d+)?E\+?\d+$/i.test(c.trim()) ? String(Math.round(Number(c))) : c.replace(/\.0$/, "").trim());

interface Columns {
  names: number[];
  phones: Map<number, ContactRelation>;
}

/** Sarlavha qatori: qaysi ustunda o'quvchi ismi, qaysilarida ota-ona raqami. O'quvchining o'z raqami ustuni olinmaydi */
function readHeader(cells: string[]): Columns | null {
  if (cells.some((c) => findPhones(c).length)) return null;
  const low = cells.map((c) => c.toLowerCase().replace(/[‘’ʻʼ`]/g, "'"));
  const has = (c: string, re: RegExp) => re.test(c);
  const parent = low.map((c) => has(c, /(^|[^\p{L}])(ota|ona|otasi|onasi|ota-ona|valiy)/u));
  const phone = low.map((c) => has(c, /tel|raqam|nomer|phone/));
  const names = low.flatMap((c, i) => (!parent[i] && !phone[i] && has(c, /ism|famil|f\.? ?i\.?|o'?quvchi|name/) ? [i] : []));
  if (!names.length) return null;
  const phones = new Map<number, ContactRelation>();
  low.forEach((c, i) => {
    if (!parent[i] || has(c, /ism|famil/)) return;
    const mother = has(c, /(^|[^\p{L}-])ona/u);
    const father = has(c, /(^|[^\p{L}])ota/u);
    phones.set(i, father && !mother && !has(c, /ota-ona/) ? "Otasi" : mother && !father ? "Onasi" : "Ota-ona");
  });
  if (!phones.size) phone.forEach((is, i) => is && !has(low[i] ?? "", /o'?quvchi/) && phones.set(i, "Ota-ona"));
  return phones.size ? { names, phones } : null;
}

function byColumns(cells: string[], cols: Columns): Omit<PhoneRow, "line"> {
  const phones = [...cols.phones].flatMap(([i, relation]) =>
    findPhones(cells[i] ?? "").map((p) => ({ relation: relationIn(cells[i] ?? "") ?? relation, phone: p.phone })),
  );
  return { name: clean(cols.names.map((i) => cells[i] ?? "").join(" ")), phones };
}

/** Sarlavhasiz: birinchi matn — ism (keyingisi ham bitta so'z bo'lsa — familiya), raqamlar — qayerda bo'lsa ham */
function freeForm(cells: string[]): Omit<PhoneRow, "line"> {
  const phones: PhoneRow["phones"] = [];
  const texts: string[] = [];
  // Kimniki ekani oldingi katakda yozilgan bo'lishi mumkin: «Onasi | 90…»
  let hint: ContactRelation | null = null;
  for (const cell of cells) {
    let at = 0;
    let rest = "";
    const found = findPhones(cell);
    found.forEach((p, i) => {
      const before = cell.slice(at, p.start);
      const after = cell.slice(p.end, found[i + 1]?.start ?? cell.length);
      phones.push({ relation: relationIn(before) ?? hint ?? relationIn(after) ?? "Ota-ona", phone: p.phone });
      rest += ` ${before}`;
      at = Math.max(at, p.end);
      hint = null;
    });
    rest += ` ${cell.slice(at)}`;
    if (!found.length) hint = relationIn(cell);
    const t = clean(rest);
    if (t.length >= 2) texts.push(t);
  }
  const [first = "", second = ""] = texts;
  return { name: !first.includes(" ") && second && !second.includes(" ") ? `${first} ${second}` : first, phones };
}

export const linesToRows = (text: string) => text.split(/\r?\n/).map((l) => l.split(/[\t;,|]/));

/** Jadval yoki matn → har qatorda o'quvchi ismi va ota-ona raqamlari */
export function parsePhoneRows(table: string[][]): { rows: PhoneRow[]; unread: string[] } {
  const rows: PhoneRow[] = [];
  const unread: string[] = [];
  let cols: Columns | null = null;
  for (const raw of table) {
    const cells = raw.map(cellText);
    const line = cells.filter(Boolean).join(", ");
    if (!line) continue;
    const header = rows.length ? null : readHeader(cells);
    if (header) {
      cols = header;
      continue;
    }
    const r = cols ? byColumns(cells, cols) : freeForm(cells);
    const seen = new Set<string>();
    const phones = r.phones.filter((p) => !seen.has(phoneKey(p.phone)) && seen.add(phoneKey(p.phone))).slice(0, MAX_CONTACTS);
    if (r.name.length >= 2 && phones.length) rows.push({ line, name: r.name, phones });
    else unread.push(line);
  }
  return { rows, unread };
}

/** «Azizaning onasi», «Aziza va Jasurning otasi»: kimligi aniq boʻlmasa «ota-onasi». relation erkin matn («Onasi», «ona») */
export function parentNote(children: readonly string[], relation: string | null): string | null {
  const [first, second, ...rest] = children;
  if (!first) return null;
  const who = /^ona/i.test(relation ?? "") ? "onasi" : /^ota(si)?$/i.test(relation?.trim() ?? "") ? "otasi" : "ota-onasi";
  const names = second ? (rest.length ? `${first} va yana ${rest.length + 1} oʻquvchi` : `${first} va ${second}`) : first;
  return `${names}ning ${who}`;
}
