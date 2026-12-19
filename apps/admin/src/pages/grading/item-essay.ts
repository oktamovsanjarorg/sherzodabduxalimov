import { countMarks, ESSAY_MAX_SCORE, type EssayAnnotations, type EssayReviewView, type PageAnnotations } from "@onatili/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../../lib/api";
import { fmtShortDateTime } from "../../lib/format";
import { emptyDraft, type GradeAi, type GradeDraft, type GradeItem, type ItemState } from "./item";

const EMPTY: PageAnnotations = { strokes: [], marks: [] };
const marksTotal = (a: EssayAnnotations) => Object.values(countMarks(a)).reduce((x, y) => x + y, 0);

const toAi = (r: EssayReviewView): GradeAi => ({
  scores: Object.fromEntries(r.criteria.map((c) => [c.key, c.score])),
  special: (r.special?.key as GradeAi["special"]) ?? null,
  total: r.totalScore,
  feedback: r.feedback,
});

const toDraft = (r: EssayReviewView): GradeDraft => ({
  scores: Object.fromEntries(r.criteria.map((c) => [c.key, c.score])),
  special: (r.special?.key as GradeDraft["special"]) ?? null,
  comments: Object.fromEntries(r.criteria.flatMap((c) => (c.comment ? [[c.key, c.comment]] : []))),
  comment: r.feedback ?? "",
  points: "",
});

/** Erkin esse va guruh essesi (ikkalasi ham Essay): varoq, AI taklifi, ustoz bahosi */
export function useEssayItem(id: string, on: boolean): ItemState {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["essay-detail", id],
    queryFn: () => api.essayDetail(id),
    enabled: on,
    refetchInterval: (x) => (x.state.data?.status === "AI_CHECKING" ? 5000 : false),
  });
  const [local, setLocal] = useState<EssayAnnotations | null>(null);
  const e = q.data;
  if (!on || !e) return { item: null, pending: on && q.isPending, error: q.error };
  const prev = e.reviews.find((r) => r.source === "TEACHER");
  const aiReview = e.reviews.find((r) => r.source === "AI");
  const anno: EssayAnnotations = local ?? {
    pages: Array.from({ length: e.pages }, (_, i) => e.annotations?.pages[i] ?? EMPTY),
    text: e.annotations?.text ?? [],
  };
  const savePages = async (pages: PageAnnotations[]) => {
    const next = { ...anno, pages };
    await api.saveHwAnnotations(id, next);
    setLocal(next);
  };
  const aiPages = aiReview?.annotations;
  const item: GradeItem = {
    kind: "essay",
    id,
    name: e.student.name,
    sub: e.prompt,
    prompt: e.prompt,
    phone: e.student.phone,
    mode: "rubric",
    max: ESSAY_MAX_SCORE,
    pageCount: e.pages,
    loadPage: (n) => api.essayPage(id, n),
    marks: anno.pages,
    editMarks: {
      save: savePages,
      aiCount: aiPages ? marksTotal(aiPages) : 0,
      importAi: async () =>
        savePages(
          anno.pages.map((p, i) => {
            const a = aiPages?.pages[i];
            return a ? { strokes: [...p.strokes, ...a.strokes], marks: [...p.marks, ...a.marks] } : p;
          }),
        ),
    },
    text: e.text,
    markableText: false,
    ai: aiReview ? toAi(aiReview) : null,
    initial: prev ? toDraft(prev) : emptyDraft(),
    reviewedNote: prev ? `Baholagan: ${prev.reviewer ?? "—"}, ${fmtShortDateTime(prev.createdAt)}` : null,
    busy: e.status === "AI_CHECKING" ? "AI hozir oʻqiyapti: taklif birozdan keyin chiqadi." : null,
    error: e.error,
    voice: e.voice ? { voice: e.voice, held: false } : null,
    transcriptBase: null,
    save: async (d, voice) => {
      await api.reviewHwEssay(id, {
        special: d.special !== undefined ? d.special : aiReview ? toAi(aiReview).special : null,
        criteria: Object.entries({ ...(aiReview ? toAi(aiReview).scores : {}), ...d.scores }).map(([key, score]) => ({
          key,
          score,
          comment: d.comments[key]?.trim() || null,
        })),
        feedback: d.comment.trim() || null,
      });
      // Ovozli izoh baho saqlangandan keyin yuboriladi (server shuni talab qiladi)
      if (voice) await api.uploadHwVoice(id, voice);
      await qc.invalidateQueries({ queryKey: ["essay-detail", id] });
    },
  };
  return { item, pending: false, error: null };
}
