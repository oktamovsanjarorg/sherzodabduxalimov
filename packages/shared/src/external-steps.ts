import { z } from "zod";
import type { ExternalTestDetail } from "./external-types";

/** Natijani bog'lash: o'quvchiga, olib tashlash (null) yoki «ro'yxatda yo'q (begona)» */
export const externalLinkBody = z.object({
  studentId: z.string().max(40).nullable(),
  outsider: z.boolean().optional(),
});
export type ExternalLinkInput = z.infer<typeof externalLinkBody>;

/** Yozma ishda AI taklifi bitta ish uchun taxminiy narx (so'm). Haqiqiy sarf oldingi sinovlardan o'lchanadi (F-04) */
export const AI_ESSAY_COST_UZS = 230;

/** Taxminiy narx so'mda (yuzlikkacha yaxlitlangan), ming xonalari bo'sh joy bilan: «41 600» */
export function aiCostLabel(essays: number): string {
  const sum = Math.round((essays * AI_ESSAY_COST_UZS) / 100) * 100;
  return sum.toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

export type StepState = "done" | "todo" | "skip";

export interface SinovStep {
  n: 1 | 2 | 3 | 4;
  title: string;
  state: StepState;
  /** Qadam tagidagi qisqa holat */
  hint: string;
}

export interface SinovProgress {
  steps: SinovStep[];
  /** Hali bog'lanmagan va begona deb belgilanmagan ismlar */
  unlinked: number;
  /** Yozma ishi bo'lishi mumkin (milliy shkala), lekin ustoz bali yo'q qatnashchilar */
  ungraded: number;
  /** E'lon qilishga tayyor: ismlar bog'langan va yozma ish baholangan */
  ready: boolean;
  /** Ustoz hozir bajarishi kerak bo'lgan birinchi qadam (hammasi tayyor bo'lsa 4) */
  current: 1 | 2 | 3 | 4;
}

/** Sinovning 4 qadami: fayl, ismlar, yozma ish, e'lon. Hammasi serverdagi ma'lumotdan hisoblanadi */
export function sinovProgress(t: ExternalTestDetail): SinovProgress {
  const unlinked = t.rows.filter((r) => !r.student && !r.outsider).length;
  const hasEssay = !!t.rasch;
  const ungraded = hasEssay ? t.rows.filter((r) => r.essayScore == null && !r.outsider).length : 0;
  const essayState: StepState = !hasEssay ? "skip" : ungraded === 0 ? "done" : "todo";
  const published = !!t.publishedAt && t.audience.students === 0;
  const steps: SinovStep[] = [
    { n: 1, title: "Fayl", state: "done", hint: `${t.participants} natija yuklandi` },
    { n: 2, title: "Ismlar", state: unlinked ? "todo" : "done", hint: unlinked ? `${unlinked} ta ism topilmadi` : "Hammasi bogʻlangan" },
    {
      n: 3,
      title: "Yozma ish",
      state: essayState,
      hint: !hasEssay ? "Bu sinovda yozma ish yoʻq" : ungraded ? `${ungraded} ta baholanmagan` : "Hammasi baholangan",
    },
    {
      n: 4,
      title: "Eʼlon",
      state: published ? "done" : "todo",
      hint: published ? "Eʼlon qilingan" : t.publishedAt ? `${t.audience.students} oʻquvchi xabar kutmoqda` : "Hali eʼlon qilinmagan",
    },
  ];
  const first = steps.find((s) => s.state === "todo");
  return { steps, unlinked, ungraded, ready: unlinked === 0 && ungraded === 0, current: first?.n ?? 4 };
}
