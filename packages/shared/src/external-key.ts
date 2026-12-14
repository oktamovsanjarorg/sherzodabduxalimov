import { sectionScore } from "./external-milliy";
import type { ExternalSection, ExternalSectionScore } from "./external-types";

/**
 * Offline test kalitini ustoz keyin o'zgartiradi: savol raqami → yangi to'g'ri harf(lar) yoki "annul" (bekor).
 * Bekor qilingan savol hammaga to'g'ri hisoblanadi (Milliy sertifikatdagidek). Kalitda yo'q savol skaner bahosida qoladi.
 */
export type ExternalKeyEdits = Record<string, string>;
export const KEY_ANNUL = "annul";

/** "b", " a,c " → "AC"; harf bo'lmasa null */
export function normalizeKey(raw: string): string | null {
  const t = raw.trim().toLowerCase();
  if (t === KEY_ANNUL) return KEY_ANNUL;
  const letters = [...new Set(t.toUpperCase().replace(/[\s,;/]+/g, ""))].sort().join("");
  return /^[A-H]{1,4}$/.test(letters) ? letters : null;
}

/**
 * Skaner bahosidan (scan: c/w/b) va o'quvchi belgilagan harflardan yangi javoblar qatori.
 * Kaliti o'zgargan savolda: bitta harf belgilangan va u yangi kalitda bo'lsa to'g'ri, belgi yo'q bo'lsa bo'sh, aks holda xato.
 */
export function applyKeyEdits(scan: string, choices: string[], edits: ExternalKeyEdits): string {
  return [...scan]
    .map((state, j) => {
      const e = edits[String(j + 1)];
      if (!e) return state;
      if (e === KEY_ANNUL) return "c";
      const ch = (choices[j] ?? "").trim().toUpperCase();
      if (!ch) return "b";
      return ch.length === 1 && e.includes(ch) ? "c" : "w";
    })
    .join("");
}

/** Javoblar qatoridan to'g'ri/xato/bo'sh, foiz va bo'limlar (Milliy bali keyin gradeMilliy da) */
export function answerTotals(answers: string, sections: ExternalSection[]) {
  const n = answers.length;
  const correct = [...answers].filter((x) => x === "c").length;
  const blank = [...answers].filter((x) => x === "b").length;
  return {
    correct,
    wrong: n - correct - blank,
    blank,
    score: correct,
    percent: n ? Math.round((correct / n) * 1000) / 10 : 0,
    sections: sections.map((s) => sectionScore(s, answers)) as ExternalSectionScore[],
  };
}
