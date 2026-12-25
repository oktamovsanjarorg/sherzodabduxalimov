import type { AttemptResult, ResultQuestion } from "./content-types";

/** Natija darajasi: ilova doira rangini shundan oladi */
export type AttemptTone = "high" | "mid" | "low";

type Scored = Pick<ResultQuestion, "type" | "isCorrect" | "maxPoints">;

/** `ring`: doiradagi foiz (milliy sertifikatda umumiy ballning 75 dan ulushi), `percent`: test foizi */
export function attemptTone(ring: number, percent: number): AttemptTone {
  return ring >= 80 ? "high" : percent >= 50 ? "mid" : "low";
}

export function attemptVerdict(percent: number): string {
  if (percent >= 86) return "Aʼlo natija!";
  if (percent >= 70) return "Yaxshi natija";
  return percent >= 50 ? "Yomon emas" : "Mavzuni takrorlang";
}

/** "4 tadan 1 tasi toʻgʻri". Esse sanalmaydi (uni ustoz ball bilan baholaydi); testda faqat esse boʻlsa null */
export function correctLine(questions: readonly Scored[]): string | null {
  const closed = questions.filter((q) => q.type !== "ESSAY");
  if (!closed.length) return null;
  return `${closed.length} tadan ${closed.filter((q) => q.isCorrect).length} tasi toʻgʻri`;
}

/**
 * Ball alohida koʻrsatiladimi: savollar har xil ballik yoki esse bor boʻlsa. Hamma savol teng boʻlsa, ball toʻgʻri javoblar
 * sonini takrorlaydi. Milliy sertifikatda savol ballari koʻrsatilmaydi (ballni Rasch modeli beradi).
 */
export function showsPoints(r: Pick<AttemptResult, "milliy"> & { questions: readonly Scored[] }): boolean {
  if (r.milliy) return false;
  return r.questions.some((q) => q.type === "ESSAY" || q.maxPoints !== r.questions[0].maxPoints);
}
