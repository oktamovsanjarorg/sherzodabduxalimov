import { z } from "zod";
import { ESSAY_PROMPT_MAX, type EssayStatusName } from "./essay-types";

/**
 * Ustoz/yordamchi o'quvchining essesini admin panelda kiritadi (offline testsiz):
 * varoq rasmlari yoki matn. AI faqat ustoz «AI tekshirsin»ni bosganda ishlaydi.
 */
export const essayEntryInput = z
  .object({
    userId: z.string().trim().min(1).max(40),
    prompt: z.string().trim().min(10, "Mavzuni to'liq yozing").max(ESSAY_PROMPT_MAX, `Mavzu ${ESSAY_PROMPT_MAX} belgidan oshmasin`),
    text: z.string().trim().max(20_000).nullable().default(null),
  })
  .refine((d) => !d.text || (d.text.match(/\S+/g)?.length ?? 0) >= 30, { message: "AI tekshiruvi uchun kamida 30 so'zli matn kerak", path: ["text"] });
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
