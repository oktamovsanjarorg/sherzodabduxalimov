import { z } from "zod";
import type { AbsenceReason } from "./absence";

/** LATE faqat eski yozuvlarda. EXCUSED ni ustoz belgilamaydi: kelmasligi oldindan aytilgan bo'lsa server o'zi qo'yadi (absence.ts) */
export const ATTENDANCE_STATUSES = ["PRESENT", "LATE", "ABSENT", "EXCUSED"] as const;
/** Ustoz belgilaydigan holatlar */
export const ATTENDANCE_MARKS = ["PRESENT", "ABSENT"] as const;
export const GRADE_MIN = 1;
export const GRADE_MAX = 5;
export type AttendanceStatusName = (typeof ATTENDANCE_STATUSES)[number];

export const ATTENDANCE_LABELS: Record<AttendanceStatusName, string> = {
  PRESENT: "Keldi",
  LATE: "Kechikdi",
  ABSENT: "Kelmadi",
  EXCUSED: "Sababli",
};

export const PARENT_FLAG_LABELS: Record<string, string> = {
  same_phone: "Ota-ona raqami oʻquvchining raqami bilan bir xil",
  student_activity: "Bu akkaunt ilovada oʻquvchi sifatida dars koʻrgan yoki test yechgan",
  many_children: "Bu akkaunt 3 tadan ortiq oʻquvchiga ulangan",
  no_student_phone: "Oʻquvchi oʻz raqamini ulashmagan",
};

export const groupInput = z.object({
  name: z.string().trim().min(1, "Guruh nomi kerak").max(100),
  schedule: z.string().trim().max(200).nullable().optional(),
  isActive: z.boolean().optional(),
});
export type GroupInput = z.infer<typeof groupInput>;

export const attendanceSaveInput = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Sana YYYY-MM-DD boʻlishi kerak"),
  items: z
    .array(
      z.object({
        studentId: z.string(),
        status: z.enum(ATTENDANCE_MARKS),
        grade: z.number().int().min(GRADE_MIN).max(GRADE_MAX).nullable().optional(),
        note: z.string().max(300).nullable().optional(),
      }),
    )
    .max(500),
});
export type AttendanceSaveInput = z.infer<typeof attendanceSaveInput>;

export const attendanceNotifyInput = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Sana YYYY-MM-DD boʻlishi kerak") });
/** asking: shuncha kelmagan o'quvchining sababini bot so'raydi (bir necha daqiqadan keyin) */
export type AttendanceNotifyResult = { notified: number; students: number; withoutParent: number; asking?: number };

export interface AdminParentInfo {
  linkId: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  name: string;
  username: string | null;
  phone: string | null;
  relation: string | null;
}

export interface AdminStudent {
  userId: string;
  studentId: string; // StudentProfile id
  name: string;
  username: string | null;
  phone: string | null;
  groupId: string | null;
  groupName: string | null;
  parents: AdminParentInfo[];
}

export interface AdminGroup {
  id: string;
  name: string;
  schedule: string | null;
  isActive: boolean;
  studentCount: number;
}

/** Guruhga taklif havolasi (t.me/bot?start=g_<kod>); null: hali yaratilmagan yoki o'chirilgan */
export interface GroupInvite {
  inviteUrl: string | null;
}

export interface AdminParentLink {
  id: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  relation: string | null;
  phone: string | null;
  flags: string[];
  createdAt: string;
  reviewedAt: string | null;
  reviewedBy: string | null;
  rejectReason: string | null;
  parent: { id: string; name: string; username: string | null; telegramId: string };
  student: { userId: string; name: string; username: string | null; phone: string | null; telegramId: string | null; groupName: string | null };
}

export interface AttendanceDay {
  date: string;
  group: AdminGroup;
  rows: {
    student: AdminStudent;
    status: AttendanceStatusName | null;
    grade: number | null;
    note: string | null;
    /** Kelmagan bo'lsa sababi; status null bo'lsa — oldindan aytilgan (davomatda «Sababli» bo'lib turadi) */
    reason?: AbsenceReason | null;
    notifiedAt: string | null;
  }[];
}

export interface AttendanceMonth {
  month: string; // YYYY-MM
  days: string[]; // davomat olingan kunlar
  rows: { student: AdminStudent; marks: Record<string, AttendanceStatusName>; grades: Record<string, number> }[];
}
