import { ESSAY_RUBRIC, formatScore, type MyExternalResultDetail } from "@onatili/shared";
import { Bands, Card, CardHead, fmtScore, Note, Score, TeacherNote } from "@onatili/ui";
import { ExternalEssaySheets } from "../../components/ExternalEssaySheets";
import { VoiceNote } from "../../components/VoiceNote";

/** Yozma ish kartasi (maket ilova-08): ustoz bahosi siyohda, 12 band chizigʻi, ustoz izohi, varaqlar */
export function ExternalEssay({ r }: { r: MyExternalResultDetail }) {
  const has = r.essayBands.length || r.essaySpecial || r.essayComment || r.essayVoice || r.essayPages || r.essayText;
  if (r.essayScore == null && !has) return null;
  const bands =
    r.essayBands.length === ESSAY_RUBRIC.length ? r.essayBands.map((b, i) => ({ score: b.score, max: b.max, group: ESSAY_RUBRIC[i]?.group ?? "" })) : [];
  return (
    <Card data-testid="external-essay">
      <CardHead title="Yozma ish" right={r.essayScore != null ? <Score value={r.essayScore} max={24} /> : undefined} />
      {r.essaySpecial && (
        <Note tone="bad" className="mb-2.5">
          {r.essaySpecial}
        </Note>
      )}
      {bands.length > 0 && <Bands bands={bands} showKey />}
      {r.essayComment && (
        <TeacherNote who="Ustoz" className="mt-3">
          {r.essayComment}
        </TeacherNote>
      )}
      {r.essayVoice && (
        <div className="mt-3">
          <VoiceNote voice={r.essayVoice} />
        </div>
      )}
      {r.essayBands.some((b) => b.comment) && (
        <ul className="mt-3 flex flex-col gap-2 text-ds-sm">
          {r.essayBands
            .filter((b) => b.comment)
            .map((b) => (
              <li key={b.label}>
                <b>
                  {b.label}, {formatScore(b.score)} / {fmtScore(b.max)}:
                </b>{" "}
                <span className="whitespace-pre-wrap text-ds-ink2">{b.comment}</span>
              </li>
            ))}
        </ul>
      )}
      <ExternalEssaySheets r={r} />
    </Card>
  );
}
