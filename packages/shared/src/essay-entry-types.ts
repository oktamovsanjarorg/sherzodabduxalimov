import { z } from "zod";
import { ESSAY_PROMPT_MAX, type EssayStatusName } from "./essay-types";

const prompt = z.string().trim().min(10, "Mavzuni to'liq yozing").max(ESSAY_PROMPT_MAX, `Mavzu ${ESSAY_PROMPT_MAX} belgidan oshmasin`);

/**
 * Ustoz/yordamchi o'quvchining qog'ozdagi essesini admin panelda kiritadi (offline testsiz): varoq rasmlari.
 * Baholashni ustoz tanlaydi: AI'ga yuboradi («AI tekshirsin») yoki o'zi baholaydi.
 */
export const essayEntryInput = z.object({
  userId: z.string().trim().min(1).max(40),
  prompt,
});
export type EssayEntryInput = z.infer<typeof essayEntryInput>;

export interface EssayEntryStudent {
  userId: string;
  name: string;
  username: string | null;
  group: string | null;
}

export interface EssayEntryDraft {
  id: string;
  status: EssayStatusName;
  pages: number;
}

// ---------------- Guruh essesi: bitta mavzu, butun guruh ----------------

export const essayBatchInput = z.object({ groupId: z.string().trim().min(1).max(40), prompt });
export type EssayBatchInput = z.infer<typeof essayBatchInput>;
export const essayBatchPromptInput = z.object({ prompt });

export interface EssayBatchGroup {
  id: string;
  name: string;
  students: number;
}

export interface EssayBatchSummary {
  id: string;
  groupName: string;
  prompt: string;
  createdAt: string;
  createdBy: string | null;
  /** Guruhdagi o'quvchilar (hozirgi) va guruhdan chiqib ketgan, lekin essesi kiritilganlar */
  students: number;
  /** Varog'i yuklanganlar */
  withPages: number;
  aiChecked: number;
  teacherGraded: number;
  /** «E'lon qilish» bosilgan payt: shungacha o'quvchilar baholangan essesini ko'rmaydi */
  publishedAt: string | null;
}

/** «E'lon qilish» natijasi */
export interface EssayBatchPublishResult {
  /** Xabar yuborilgan o'quvchilar */
  sent: number;
  /** Baholangan, lekin botga ulanmagan: ulanganda natijani ko'radi va xabar oladi */
  noBot: number;
  /** Varog'i bor, lekin hali baholanmagan: baholangach xabar o'zi boradi */
  ungraded: number;
}

export interface EssayBatchRow {
  userId: string;
  name: string;
  /** Telefonning oxirgi 4 raqami: ismdosh o'quvchilarni ajratish uchun */
  phone4: string | null;
  /** Guruhdan chiqib ketgan, lekin essesi kiritilgan */
  left: boolean;
  /** Botga ulangan: e'lon qilinganda natija xabari boradi (ulanmaganga ulanganda boradi) */
  telegram: boolean;
  essay: {
    id: string;
    status: EssayStatusName;
    pages: number;
    ai: number | null;
    teacher: number | null;
    error: string | null;
  } | null;
}

/** «AI'ga yuborish» natijasi: nechtasi yuborildi va nechtasi nima sababdan qoldi */
export interface EssayBatchCheckResult {
  queued: number;
  /** AI hisobi to'xtagan (mablag' tugagan): hisob tiklangach o'zi qayta tekshiriladi */
  paused: number;
  /** Navbatga qo'yib bo'lmadi yoki shu orada o'zgardi: qayta bosish mumkin */
  failed: number;
}

export interface EssayBatchDetail extends Omit<EssayBatchSummary, "students"> {
  aiEnabled: boolean;
  rows: EssayBatchRow[];
}
