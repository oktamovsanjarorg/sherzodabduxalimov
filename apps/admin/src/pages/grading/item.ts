import type { EssaySpecialKey, PageAnnotations, TextMark, VoiceView } from "@onatili/shared";
import { ESSAY_RUBRIC } from "@onatili/shared";
import type { GradeKind } from "../../lib/grading-api";

/** Ustoz kiritgan narsa: qoralama sifatida qurilmada saqlanadi (T-07) */
export interface GradeDraft {
  /** Faqat ustoz qoʻygan ballar (AI taklifi bu yerga tushmaydi) */
  scores: Record<string, number>;
  /** undefined: tanlanmagan (AI taklifi koʻrinadi), null: ustoz «maxsus holat yoʻq» dedi */
  special?: EssaySpecialKey | null;
  comments: Record<string, string>;
  comment: string;
  /** Oddiy ball (milliy boʻlmagan sinov essesi) */
  points: string;
  /** AI oʻqigan matnning ustoz tuzatgani (qogʻoz sinov) */
  transcript?: { text: string; checked: boolean };
  textMarks?: TextMark[];
}

export const emptyDraft = (): GradeDraft => ({ scores: {}, comments: {}, comment: "", points: "" });

/** AI taklifi: qalamda koʻrsatiladi, hech qachon yakuniy baho emas */
export interface GradeAi {
  scores: Record<string, number>;
  special: EssaySpecialKey | null;
  total: number;
  feedback: string | null;
}

export interface GradeItem {
  kind: GradeKind;
  id: string;
  name: string;
  /** «Milliy sinov 20-dekabr» yoki esse mavzusi */
  sub: string;
  prompt: string | null;
  phone?: string | null;
  mode: "rubric" | "points";
  /** Eng yuqori ball (rubrikada 24) */
  max: number;
  pageCount: number;
  loadPage: (n: number) => Promise<string>;
  /** Varaq ustidagi belgilar (ustoz yoki AI) */
  marks: PageAnnotations[];
  /** Belgilarni oʻzgartirish: faqat erkin va guruh essesida */
  editMarks?: { save: (pages: PageAnnotations[]) => Promise<void>; aiCount: number; importAi: () => Promise<void> };
  text: string | null;
  /** Matn ustida xato belgilash (ilovadagi milliy sinov essesi) */
  markableText: boolean;
  ai: GradeAi | null;
  /** Oldingi ustoz bahosi (qayta baholash): boʻlmasa boʻsh */
  initial: GradeDraft;
  /** «Baholagan: Nodira, 18-dekabr» */
  reviewedNote: string | null;
  /** AI hozir oʻqiyapti: baholash mumkin, lekin taklif kechikadi */
  busy: string | null;
  error: string | null;
  voice: { voice: VoiceView; held: boolean } | null;
  recheck?: { label: string; run: () => Promise<void> };
  removePage?: (n: number) => Promise<void>;
  /** AI oʻqigan matn mavjud boʻlsa, ustoz uni varoq bilan solishtiradi */
  transcriptBase: string | null;
  save: (d: GradeDraft, voice: Blob | null) => Promise<void>;
}

export interface ItemState {
  item: GradeItem | null;
  pending: boolean;
  error: unknown;
}

/** Ustoz ballari ustiga AI taklifi: AI taklif qilgan bandning ustoz qoʻymagani ham jami ballga kiradi */
export const effectiveScores = (d: GradeDraft, ai: GradeAi | null): Record<string, number> => ({ ...(ai?.scores ?? {}), ...d.scores });
export const effectiveSpecial = (d: GradeDraft, ai: GradeAi | null): EssaySpecialKey | null => (d.special !== undefined ? d.special : (ai?.special ?? null));

export const rubricKeys = ESSAY_RUBRIC.map((c) => c.key as string);
