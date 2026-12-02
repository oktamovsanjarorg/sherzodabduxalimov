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
  /** Guruhdagi o'quvchilar (hozirgi) */
  students: number;
  /** Varog'i yuklanganlar */
  withPages: number;
  aiChecked: number;
  teacherGraded: number;
}

export interface EssayBatchRow {
  userId: string;
  name: string;
  /** Guruhdan chiqib ketgan, lekin essesi kiritilgan */
  left: boolean;
  essay: {
    id: string;
    status: EssayStatusName;
    pages: number;
    ai: number | null;
    teacher: number | null;
    error: string | null;
  } | null;
}

export interface EssayBatchDetail extends Omit<EssayBatchSummary, "students"> {
  aiEnabled: boolean;
  rows: EssayBatchRow[];
}
