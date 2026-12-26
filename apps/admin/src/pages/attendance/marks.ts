import { absenceLine, type AdminStudent, type AttendanceDay, type AttendanceSaveInput } from "@onatili/shared";

/** Bir o'quvchining belgisi: ikki holat (keldi / kelmadi), baho va izoh */
export type Mark = { present: boolean; grade: number | null; note: string };
export type DayRow = AttendanceDay["rows"][number];

/** Belgilanmagan o'quvchi «keldi» deb turadi: ustoz faqat kelmaganlarni belgilaydi */
export const DEFAULT_MARK: Mark = { present: true, grade: null, note: "" };

/** Kechikkan (eski yozuv) — keldi, sababli — kelmadi. Kelmasligi oldindan aytilgan oʻquvchi belgilanmasdan ham «kelmadi» deb turadi */
export function toMark(r: DayRow): Mark {
  if (!r.status) return r.reason ? { ...DEFAULT_MARK, present: false } : DEFAULT_MARK;
  return { present: r.status === "PRESENT" || r.status === "LATE", grade: r.grade, note: r.note ?? "" };
}

export const sameMark = (a: Mark, b: Mark) => a.present === b.present && a.grade === b.grade && a.note.trim() === b.note.trim();

/** Kelmasligi oldindan aytilgan: «Sababli» */
export const isExcused = (r: DayRow) => r.status === "EXCUSED" || (!r.status && !!r.reason);

/** Kelmaganning ismi tagida: «Kasal, onasi aytdi», «Sababi aytilmagan», «Oldindan aytilgan: kasal» */
export const absentSub = (r: DayRow) => (isExcused(r) ? absenceLine(r) : absenceLine(r.status === "ABSENT" ? r : { status: "ABSENT" }));

export const hasParent = (s: AdminStudent) => s.parents.some((p) => p.status === "APPROVED");

/** Saqlanadigan qatorlar: yangi yoki o'zgargan. O'zgartirilmagan eski (kechikdi, sababli) yozuvlarga tegilmaydi */
export function saveItems(rows: DayRow[], marks: Record<string, Mark>): AttendanceSaveInput["items"] {
  return rows
    .filter((r) => !r.status || !sameMark(marks[r.student.studentId] ?? DEFAULT_MARK, toMark(r)) || r.status === "PRESENT" || r.status === "ABSENT")
    .map((r) => {
      const m = marks[r.student.studentId] ?? DEFAULT_MARK;
      return {
        studentId: r.student.studentId,
        status: m.present ? ("PRESENT" as const) : ("ABSENT" as const),
        grade: m.present ? m.grade : null,
        note: m.note.trim() || null,
      };
    });
}

/** Sana + guruh uchun saqlash holati. isToday: eski kunda «kelmadi» haqida hech kimga xabar bormaydi */
export function dayState(rows: DayRow[], marks: Record<string, Mark>, isToday: boolean) {
  const isNew = rows.every((r) => !r.status);
  const changed = rows.filter((r) => !sameMark(marks[r.student.studentId] ?? DEFAULT_MARK, toMark(r)));
  const absent = (r: DayRow) => !(marks[r.student.studentId] ?? DEFAULT_MARK).present && !isExcused(r);
  // «Kelmadi»ni keyin bot oʻzi soʻraydi: bu yerda faqat yangi belgilangani sanaladi
  const waits = (r: DayRow) => (absent(r) ? isToday && (!r.status || changed.includes(r)) : !r.status || !r.notifiedAt || changed.includes(r));
  return {
    isNew,
    changed: changed.length,
    // Yuboriladigan: tasdiqlangan ota-onasi bor
    toSend: rows.filter((r) => hasParent(r.student) && waits(r)).length,
    unsent: rows.filter((r) => r.status && r.status !== "ABSENT" && !r.notifiedAt).length,
  };
}
