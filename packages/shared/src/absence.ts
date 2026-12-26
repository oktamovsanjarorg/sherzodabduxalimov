import { z } from "zod";
import type { AttendanceStatusName } from "./attendance-types";
import { addDays, daysBetween, YMD_RE } from "./period";
import { parseSchedule } from "./stats-types";

/**
 * «Nega kelmadi?»: sababini ota-ona yoki o'quvchi aytadi (botdagi savol yoki ilovada oldindan), ustoz yozmaydi.
 * Oldindan aytilgan bo'lsa davomatda «Sababli» (EXCUSED), keyin aytilgan bo'lsa «Kelmadi»ligicha qoladi.
 */
export const ABSENCE_KINDS = ["SICK", "FAMILY", "OTHER"] as const;
export type AbsenceKind = (typeof ABSENCE_KINDS)[number];
export const ABSENCE_LABELS: Record<AbsenceKind, string> = { SICK: "Kasal", FAMILY: "Oilaviy sabab", OTHER: "Boshqa" };
export type AbsenceSourceName = "MOTHER" | "FATHER" | "PARENT" | "STUDENT";
export const ABSENCE_TEXT_MAX = 200;

export interface AbsenceReason {
  kind: AbsenceKind;
  /** OTHER bo'lsa o'z so'zi */
  text: string | null;
  by: AbsenceSourceName;
}

const SAID: Record<AbsenceSourceName, string> = { MOTHER: "onasi aytdi", FATHER: "otasi aytdi", PARENT: "ota-onasi aytdi", STUDENT: "oʻzi aytdi" };

/** ParentLink.relation yoki ustoz kiritgan raqam yonidagi so'z: «ona», «Onasi», «Otasi», «Ota-ona» */
export function absenceSource(relation: string | null | undefined): AbsenceSourceName {
  const r = relation?.trim() ?? "";
  if (/^ona/i.test(r)) return "MOTHER";
  return /^ota(si)?$/i.test(r) ? "FATHER" : "PARENT";
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** «Kasal» yoki o'z so'zi */
export const absenceWord = (r: Pick<AbsenceReason, "kind" | "text">) => (r.kind === "OTHER" && r.text ? capital(r.text) : ABSENCE_LABELS[r.kind]);

/** «Kasal, onasi aytdi» */
export const absenceSaid = (r: AbsenceReason) => `${absenceWord(r)}, ${SAID[r.by]}`;

/** Ustozda kelmagan o'quvchi ismi tagidagi yozuv. note: eski yozuvlar (sababini ustoz yozgan payt) */
export function absenceLine(a: { status: AttendanceStatusName | null; reason?: AbsenceReason | null; note?: string | null }): string {
  if (a.status === "ABSENT") return a.reason ? absenceSaid(a.reason) : a.note || "Sababi aytilmagan";
  // Hali belgilanmagan yoki «Sababli»: oldindan aytilgan
  if (a.reason) return `Sababli, oldindan aytilgan: ${a.reason.kind === "OTHER" ? absenceWord(a.reason) : absenceWord(a.reason).toLowerCase()}`;
  return a.note || "Sababli";
}

// ---------------- Oldindan aytish ----------------

export const absenceNoticeInput = z
  .object({
    /** Ota-ona: qaysi farzandi. O'quvchining o'zi yozsa berilmaydi */
    studentId: z.string().min(1).max(40).nullish(),
    date: z.string().regex(YMD_RE, "Sana YYYY-MM-DD boʻlishi kerak"),
    kind: z.enum(ABSENCE_KINDS),
    text: z.string().trim().max(ABSENCE_TEXT_MAX, "Sabab juda uzun").nullish(),
  })
  .refine((d) => d.kind !== "OTHER" || (d.text?.length ?? 0) >= 2, "Sababini yozing");
export type AbsenceNoticeInput = z.infer<typeof absenceNoticeInput>;

export interface AbsenceNoticeView extends AbsenceReason {
  id: string;
  date: string;
  /** Shu odam bekor qila oladi (o'quvchi ota-onasi aytganini bekor qilolmaydi) */
  canCancel: boolean;
}
export interface AbsenceAhead {
  /** Oldindan aytsa bo'ladigan dars kunlari, eng yaqini birinchi */
  days: string[];
  notices: AbsenceNoticeView[];
}

const AHEAD_DAYS = 14;
const AHEAD_MAX = 6;

/**
 * Oldindan aytish mumkin bo'lgan kunlar: jadvaldagi dars kunlari (ikki hafta ichida, ko'pi bilan 6 ta). Bugungi dars boshlangan bo'lsa kirmaydi:
 * bu endi «oldindan» emas. Jadvaldan kun tushunilmasa keyingi 6 kunning hammasi.
 */
export function lessonDaysAhead(schedule: string | null, today: string, nowMin: number): string[] {
  const s = parseSchedule(schedule);
  const out: string[] = [];
  for (let i = 0; i < AHEAD_DAYS && out.length < AHEAD_MAX; i++) {
    if (i === 0 && s.minutes !== null && nowMin >= s.minutes) continue;
    const day = addDays(today, i);
    if (!s.days || s.days.includes(new Date(`${day}T00:00:00Z`).getUTCDay())) out.push(day);
  }
  return out;
}

// ---------------- Botdagi savol ----------------

/** Xabardagi kun: «bugun», «kecha» yoki «24.12.2026 kuni» */
export function absenceDayWord(date: string, today: string): string {
  const ago = daysBetween(date, today);
  if (ago === 0) return "bugun";
  return ago === 1 ? "kecha" : `${date.split("-").reverse().join(".")} kuni`;
}
