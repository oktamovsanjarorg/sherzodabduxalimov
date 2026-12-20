import { formatScore } from "@onatili/shared";
import { AiNote, Button, Score, Textarea } from "@onatili/ui";
import { RotateCcw } from "lucide-react";
import { useState } from "react";
import { VoicePlayer, VoiceRecorder } from "../../components/VoiceRecorder";
import { errMsg } from "../../lib/api";
import { useToast } from "../../lib/toast";
import { BandPicker } from "./BandPicker";
import { effectiveScores, effectiveSpecial, type GradeDraft, type GradeItem } from "./item";
import { ESSAY_RUBRIC, ESSAY_SPECIAL, rubricScore } from "@onatili/shared";

/** Jami ball: maxsus holat boʻlsa uning bali, aks holda 12 bandning (ustoz + AI taklifi) yigʻindisi. Hamma band toʻlmagan boʻlsa null */
export function totalOf(item: GradeItem, d: GradeDraft): number | null {
  if (item.mode === "points") {
    const v = Number(d.points.replace(",", "."));
    return d.points.trim() !== "" && Number.isFinite(v) && v >= 0 && v <= item.max ? v : null;
  }
  const special = effectiveSpecial(d, item.ai);
  if (special) return ESSAY_SPECIAL[special].score;
  const s = effectiveScores(d, item.ai);
  if (!ESSAY_RUBRIC.every((c) => s[c.key] !== undefined)) return null;
  return rubricScore(
    null,
    Object.entries(s).map(([key, score]) => ({ key, score })),
  ).total;
}

function Points({ item, draft, onChange }: { item: GradeItem; draft: GradeDraft; onChange: (d: GradeDraft) => void }) {
  const bad = draft.points.trim() !== "" && totalOf(item, draft) === null;
  return (
    <div className="flex flex-col gap-2 rounded-ds-card bg-ds-paper p-3">
      <label htmlFor="grade-points" className="text-[15px] font-semibold">
        Ball (0 – {formatScore(item.max)})
      </label>
      <input
        id="grade-points"
        className="input text-lg font-bold"
        inputMode="decimal"
        value={draft.points}
        onChange={(e) => onChange({ ...draft, points: e.target.value.replace(/[^\d.,]/g, "") })}
        placeholder="0"
      />
      <div className="flex flex-wrap gap-1.5">
        {[0.25, 0.5, 0.75, 1].map((f) => (
          <button
            key={f}
            type="button"
            className="min-h-[40px] rounded-full bg-ds-well px-3.5 text-[14px] font-semibold"
            onClick={() => onChange({ ...draft, points: formatScore(item.max * f) })}
          >
            {formatScore(item.max * f)}
          </button>
        ))}
      </div>
      {bad && <p className="text-ds-sm font-semibold text-ds-pen">Ball 0 dan {formatScore(item.max)} gacha boʻlishi kerak</p>}
    </div>
  );
}

/** «Mezon»: bandlar (yoki oddiy ball), izoh, ovozli izoh. AI taklifi qalamda */
export function GradeForm({
  item,
  draft,
  onChange,
  voice,
  onVoice,
}: {
  item: GradeItem;
  draft: GradeDraft;
  onChange: (d: GradeDraft) => void;
  voice: Blob | null;
  onVoice: (b: Blob | null) => void;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const total = totalOf(item, draft);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-end gap-3 rounded-ds-card bg-ds-paper p-3">
        <div className="flex-1">
          <p className="mb-1 text-ds-sm font-semibold text-ds-ink2">Sizning bahoyingiz</p>
          {total === null ? <span className="font-ds-serif text-[22px] text-ds-ink2">—</span> : <Score value={total} max={item.max} size="lg" />}
        </div>
        {item.ai && (
          <div className="text-right">
            <p className="mb-1 text-ds-sm font-semibold text-ds-ink2">AI taxmini</p>
            <Score value={item.ai.total} max={item.max} ai />
          </div>
        )}
      </div>
      {item.reviewedNote && <p className="text-ds-sm text-ds-ink2">{item.reviewedNote}. Oʻzgartirsangiz yangi baho saqlanadi.</p>}
      {item.mode === "points" ? <Points item={item} draft={draft} onChange={onChange} /> : <BandPicker draft={draft} ai={item.ai} onChange={onChange} />}
      {item.ai?.feedback && <AiNote>{item.ai.feedback}</AiNote>}
      <label className="flex flex-col gap-1.5 text-[15px] font-semibold">
        Izoh (oʻquvchi va ota-onaga koʻrinadi)
        <Textarea
          className="min-h-[96px]"
          value={draft.comment}
          maxLength={3000}
          onChange={(e) => onChange({ ...draft, comment: e.target.value })}
          placeholder="Kuchli tomonlari, xatolari, tavsiyalar…"
        />
      </label>
      {item.voice && !voice && (
        <div className="rounded-ds-card bg-ds-paper p-3">
          <p className="mb-1 text-ds-xs font-semibold text-ds-ink2">Saqlangan ovozli izoh</p>
          <VoicePlayer voice={item.voice.voice} held={item.voice.held} />
        </div>
      )}
      <VoiceRecorder value={voice} onChange={onVoice} />
      {item.recheck && (
        <Button
          variant="sec"
          size="sm"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            item.recheck
              ?.run()
              .then(
                () => toast("AIʼga yuborildi"),
                (e) => toast(errMsg(e), "error"),
              )
              .finally(() => setBusy(false));
          }}
        >
          <RotateCcw size={14} aria-hidden="true" /> {item.recheck.label}
        </Button>
      )}
    </div>
  );
}
