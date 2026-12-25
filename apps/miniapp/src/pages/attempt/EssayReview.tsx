import { formatScore, type ResultQuestion } from "@onatili/shared";
import { Note, TeacherNote } from "@onatili/ui";
import { MarkedText, MarksLegend } from "../../components/Marked";
import { VoiceNote } from "../../components/VoiceNote";

/** Testdagi esse: yozgan matni, ustoz bahosi (mezon boʻyicha), izohi va ovozi */
export function EssayReview({ q }: { q: ResultQuestion }) {
  const marks = q.textMarks ?? [];
  return (
    <div className="mt-2 flex flex-col gap-3 text-[14.5px]">
      {q.yourText ? (
        <details>
          <summary className="cursor-pointer font-semibold text-ds-brand-ink">
            Yozgan essengiz{marks.length ? `, ustoz ${marks.length} ta xatoni belgilagan` : ""}
          </summary>
          <div className="mt-2 flex flex-col gap-2 break-words rounded-ds-ctl bg-ds-mute p-3">
            {marks.length ? <MarksLegend a={{ pages: [], text: marks }} /> : null}
            {marks.length ? <MarkedText text={q.yourText} marks={marks} /> : <p className="whitespace-pre-line">{q.yourText}</p>}
          </div>
        </details>
      ) : (
        <p>Esse yozmagansiz.</p>
      )}
      {q.voice && <VoiceNote voice={q.voice} />}
      {q.special && <Note tone="bad">{q.special.label}: esse mezon boʻyicha tekshirilmaydi</Note>}
      {q.rubric && q.rubric.length > 0 && (
        <ul className="divide-y divide-ds-line">
          {q.rubric.map((c) => (
            <li key={c.key} className="flex items-baseline justify-between gap-3 py-2 text-ds-sm">
              <span className="min-w-0">{c.label}</span>
              <span className="flex-none font-[650]">
                {formatScore(c.score)} / {c.max}
              </span>
            </li>
          ))}
        </ul>
      )}
      {q.reviewComment && <TeacherNote who="Ustoz izohi">{q.reviewComment}</TeacherNote>}
    </div>
  );
}
