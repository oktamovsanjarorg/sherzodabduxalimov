import type { EssaySpecialKey, OfflineEssayDetail, PageAnnotations } from "@onatili/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { fmtDateTime } from "../../lib/format";
import { offlineApi } from "../../lib/offline-essay-api";
import { emptyDraft, type GradeDraft, type GradeItem, type ItemState } from "./item";

const EMPTY: PageAnnotations = { strokes: [], marks: [] };

const draftOf = (d: OfflineEssayDetail): GradeDraft => ({
  ...emptyDraft(),
  transcript: { text: d.transcript ?? d.text ?? "", checked: !!d.transcript },
  ...(d.review ? { scores: { ...d.review.scores }, special: d.review.special, comments: { ...d.review.comments }, comment: d.review.comment ?? "" } : {}),
});

/** Qogʻoz sinov yozma ishi: varaq rasmi, AI oʻqigan matn va taklif (AI oʻchiq boʻlsa yoʻq), ustoz bahosi */
export function useTestItem(id: string, on: boolean): ItemState {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["offline-essay", id],
    queryFn: () => offlineApi.detail(id),
    enabled: on,
    refetchInterval: (x) => (x.state.data?.status === "CHECKING" ? 5000 : false),
  });
  const d = q.data;
  if (!on || !d) return { item: null, pending: on && q.isPending, error: q.error };
  const refresh = async () => {
    qc.removeQueries({ queryKey: ["grade-page", `test:${id}`] });
    await qc.invalidateQueries({ queryKey: ["offline-essay", id] });
  };
  const ai = d.ai;
  const canRecheck = d.status === "FAILED" || d.status === "CHECKED" || (d.status === "DRAFT" && d.pages > 0);
  const item: GradeItem = {
    kind: "test",
    id,
    name: d.name,
    sub: d.prompt ?? "Qogʻoz sinov yozma ishi",
    prompt: d.prompt,
    mode: "rubric",
    max: 24,
    pageCount: d.pages,
    loadPage: (n) => offlineApi.page(id, n),
    marks: Array.from({ length: d.pages }, (_, i) => ai?.annotations?.pages[i] ?? EMPTY),
    text: d.text,
    markableText: false,
    ai: ai
      ? {
          scores: Object.fromEntries(ai.criteria.map((c) => [c.key, c.score])),
          special: (ai.special?.key as EssaySpecialKey | undefined) ?? null,
          total: ai.total,
          feedback: ai.feedback ?? null,
        }
      : null,
    initial: draftOf(d),
    reviewedNote: d.review ? `Baholagan: ${d.review.reviewer ?? "—"}, ${fmtDateTime(d.review.reviewedAt)}` : null,
    busy: d.status === "CHECKING" ? "AI hozir oʻqiyapti: bir necha daqiqa olishi mumkin, taklif chiqquncha oʻzingiz baholay olasiz." : null,
    error: d.error,
    voice: d.voice ? { voice: d.voice, held: !d.published } : null,
    recheck: canRecheck
      ? { label: d.status === "DRAFT" ? "AI tekshirsin" : "AI qayta tekshirsin", run: async () => (await offlineApi.check(d.testId, [id]), await refresh()) }
      : undefined,
    removePage: d.status === "CHECKING" ? undefined : async (n) => (await offlineApi.removePage(id, n), await refresh()),
    transcriptBase: d.text,
    save: async (v, voice) => {
      const scores = Object.entries({ ...(ai ? Object.fromEntries(ai.criteria.map((c) => [c.key, c.score])) : {}), ...v.scores });
      const special = v.special !== undefined ? v.special : ((ai?.special?.key as EssaySpecialKey | undefined) ?? null);
      await offlineApi.confirm(id, {
        special,
        scores: special ? {} : Object.fromEntries(scores),
        transcript: d.text && v.transcript?.checked ? v.transcript.text : null,
        comment: v.comment.trim() || null,
        comments: special
          ? {}
          : Object.fromEntries(
              Object.entries(v.comments)
                .filter(([k, c]) => c.trim() && v.scores[k] !== undefined)
                .map(([k, c]) => [k, c.trim()]),
            ),
      });
      // Ovozli izoh ball saqlangandan keyin yuboriladi (server shuni talab qiladi)
      if (voice) await offlineApi.uploadVoice(id, voice);
      qc.invalidateQueries({ queryKey: ["offline-essay-agreement"] });
    },
  };
  return { item, pending: false, error: null };
}
