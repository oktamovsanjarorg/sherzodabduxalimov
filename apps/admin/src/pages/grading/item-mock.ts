import { ESSAY_MAX_SCORE, formatScore, type AdminEssay, type EssaySpecialKey } from "@onatili/shared";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { fmtShortDateTime } from "../../lib/format";
import { emptyDraft, type GradeDraft, type GradeItem, type ItemState } from "./item";

const draftOf = (e: AdminEssay): GradeDraft => ({
  ...emptyDraft(),
  scores: Object.fromEntries((e.rubric ?? []).map((c) => [c.key, c.score])),
  special: e.points === null ? undefined : ((e.special as EssaySpecialKey | null) ?? null),
  points: e.points !== null && !e.milliy ? formatScore(e.points) : "",
  comment: e.reviewComment ?? "",
  textMarks: e.textMarks ?? [],
});

/** Ilovadagi sinov essesi: matn (varoq yoʻq). Milliy testda 12 band va matndagi belgilar, boshqasida oddiy ball */
export function useMockItem(id: string, on: boolean): ItemState {
  const [attemptId = "", questionId = ""] = id.split(":");
  const q = useQuery({
    queryKey: ["essays", "grade", id],
    queryFn: async () => {
      const find = (l: AdminEssay[]) => l.find((x) => x.attemptId === attemptId && x.questionId === questionId);
      return find(await api.essays("pending")) ?? find(await api.essays("reviewed")) ?? null;
    },
    enabled: on,
  });
  const e = q.data;
  if (!on || !e) return { item: null, pending: on && q.isPending, error: q.error ?? (q.isSuccess && on ? new Error("Esse topilmadi") : null) };
  const item: GradeItem = {
    kind: "mock",
    id,
    name: e.student.name,
    sub: `${e.testTitle} · ${e.words} ta soʻz`,
    prompt: e.prompt.replace(/\*\*|#\s?/g, ""),
    mode: e.milliy ? "rubric" : "points",
    max: e.milliy ? ESSAY_MAX_SCORE : e.maxPoints,
    pageCount: 0,
    loadPage: () => Promise.reject(new Error("Varoq yoʻq")),
    marks: [],
    text: e.text,
    markableText: e.milliy,
    ai: null,
    initial: draftOf(e),
    reviewedNote: e.reviewedAt ? `Baholangan: ${fmtShortDateTime(e.reviewedAt)}` : null,
    busy: null,
    error: null,
    voice: e.voice ? { voice: e.voice, held: false } : null,
    transcriptBase: null,
    save: async (d, voice) => {
      const comment = d.comment.trim() || null;
      if (e.milliy) {
        // Matndagi belgilar baho bilan birga saqlanadi
        await api.saveMockMarks(attemptId, questionId, d.textMarks ?? []);
        await api.reviewEssay(attemptId, questionId, {
          special: d.special ?? null,
          criteria: Object.entries(d.scores).map(([key, score]) => ({ key, score })),
          comment,
        });
      } else {
        await api.reviewEssay(attemptId, questionId, { points: Number(d.points.replace(",", ".")), comment });
      }
      if (voice) await api.uploadMockVoice(attemptId, questionId, voice);
    },
  };
  return { item, pending: false, error: null };
}
