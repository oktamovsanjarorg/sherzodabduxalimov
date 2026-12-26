import type { AbsenceNotice, Attendance, Prisma } from "@onatili/db";
import type { AttendanceSaveInput } from "@onatili/shared";
import { askTime } from "../absence/ask-runner";

type Item = AttendanceSaveInput["items"][number];
type Row = Omit<Prisma.AttendanceUncheckedCreateInput, "id" | "studentId" | "groupId" | "date">;

const away = (s: Attendance["status"] | undefined) => s === "ABSENT" || s === "EXCUSED";

/**
 * Bitta o'quvchining belgisi bazaga nima bo'lib yoziladi. null: o'zgarmagan.
 * - Kelmasligi oldindan aytilgan bo'lsa «Kelmadi» emas, «Sababli» bo'ladi (sababi bilan).
 * - «Kelmadi»: ota-onaga xabar shu yerda emas, bir necha daqiqadan keyin «Nega kelmadi?» bo'lib ketadi (absence/ask-runner.ts).
 *   Faqat bugungi dars uchun: eski kunni to'ldirganda hech kim bezovta qilinmaydi.
 * - Ustoz «Kelmadi»ni savol ketmasidan tuzatsa, xabar umuman ketmaydi.
 */
export function attendanceRow(item: Item, before: Attendance | undefined, notice: AbsenceNotice | undefined, isToday: boolean): Row | null {
  const absent = item.status === "ABSENT";
  const status = absent && notice ? "EXCUSED" : item.status;
  // Kelmaganning sababini ustoz yozmaydi; eski yozuvlardagi izoh saqlanadi
  const note = absent ? (away(before?.status) ? (before?.note ?? null) : null) : item.note?.trim() || null;
  const grade = absent ? null : (item.grade ?? null);
  if (before && before.status === status && (before.note ?? null) === note && (before.grade ?? null) === grade) return null;

  const wasSent = Boolean(before?.notifiedAt);
  const row: Row = { status, grade, note, askAt: null, ...(wasSent ? { corrected: true } : {}) };
  if (status === "ABSENT") {
    const ask = isToday && !before?.reasonAt;
    return { ...row, askAt: ask ? askTime() : null, askedAt: null, reaskedAt: null };
  }
  if (status === "EXCUSED" && notice)
    return { ...row, notifiedAt: null, reasonKind: notice.kind, reasonText: notice.text, reasonBy: notice.by, reasonAt: notice.createdAt };
  // Oldin «keldi» deb aytilgan, adashib «Kelmadi» bosilib darrov qaytarilgan: ota-ona hech narsa bilmaydi, xabar shart emas
  const undone = wasSent && before?.askAt && grade === null && note === null;
  return undone ? row : { ...row, notifiedAt: null };
}
