import type { AdminStudent, AttendanceDay, AttendanceSaveInput } from "@onatili/shared";

/** Bir o'quvchining belgisi: ikki holat (keldi / kelmadi), baho va izoh */
export type Mark = { present: boolean; grade: number | null; note: string };
export type DayRow = AttendanceDay["rows"][number];

/** Belgilanmagan o'quvchi «keldi» deb turadi: ustoz faqat kelmaganlarni belgilaydi */
export const DEFAULT_MARK: Mark = { present: true, grade: null, note: "" };

/** Eski yozuvlar: kechikkan — keldi, sababli — kelmadi (sababi izohda) */
export function toMark(r: DayRow): Mark {
  if (!r.status) return DEFAULT_MARK;
  return { present: r.status === "PRESENT" || r.status === "LATE", grade: r.grade, note: r.note ?? "" };
}

export const sameMark = (a: Mark, b: Mark) => a.present === b.present && a.grade === b.grade && a.note.trim() === b.note.trim();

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

/** Sana + guruh uchun saqlash holati */
export function dayState(rows: DayRow[], marks: Record<string, Mark>) {
  const isNew = rows.every((r) => !r.status);
  const changed = rows.filter((r) => !sameMark(marks[r.student.studentId] ?? DEFAULT_MARK, toMark(r)));
  // Yuboriladigan: yangi/o'zgargan yoki hali yuborilmagan, tasdiqlangan ota-onasi bor
  const toSend = rows.filter((r) => hasParent(r.student) && (!r.status || !r.notifiedAt || changed.includes(r)));
  return { isNew, changed: changed.length, toSend: toSend.length, unsent: rows.filter((r) => r.status && !r.notifiedAt).length };
}
