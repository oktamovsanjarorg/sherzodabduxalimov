import { ESSAY_RUBRIC, type MyEssaySummary } from "@onatili/shared";
import type { Band } from "@onatili/ui";

/** Oxirgi n ta baholangan essening har bandi bo'yicha o'rtacha (mezon chizig'i uchun) */
export function averageBands(essays: Pick<MyEssaySummary, "bands">[], n = 5): Band[] {
  const used = essays.filter((e) => e.bands.length).slice(0, n);
  if (!used.length) return [];
  return ESSAY_RUBRIC.map((c) => ({
    group: c.group,
    max: c.max,
    score: used.reduce((s, e) => s + (e.bands.find((b) => b.key === c.key)?.score ?? 0), 0) / used.length,
  }));
}

/** Hali esse yo'q: bo'sh (qalamdagi) mezon chizig'i */
export const emptyBands = (): Band[] => ESSAY_RUBRIC.map((c) => ({ group: c.group, max: c.max, score: 0 }));
