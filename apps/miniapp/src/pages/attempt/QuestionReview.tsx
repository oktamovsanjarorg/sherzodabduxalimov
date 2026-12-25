import { formatScore, type ResultQuestion } from "@onatili/shared";
import { Card, Tag, cx } from "@onatili/ui";
import { Markdown } from "../../components/Markdown";
import { EssayReview } from "./EssayReview";
import { QUESTION_TEXT, letter } from "./styles";

/** Bitta savolning tahlili: natija soʻz bilan, oʻz javobi, toʻgʻri javob va izoh */
export function QuestionReview({ q, n, milliy, showPoints }: { q: ResultQuestion; n: number; milliy: boolean; showPoints: boolean }) {
  const essay = q.type === "ESSAY";
  // Tekshirilayotgan essening bali hali yoʻq: yorliq aytadi
  const points = q.points !== null && (showPoints || essay) ? `${formatScore(q.points)} / ${formatScore(milliy ? 24 : q.maxPoints)} ball` : null;
  return (
    <Card data-testid="review">
      <div className="flex min-h-6 items-center justify-between gap-2">
        <p className="text-ds-sm text-ds-ink2">
          {n}-savol{points && `, ${points}`}
        </p>
        {/* Esse «toʻgʻri» yoki «xato» emas: uni ball va ustoz izohi aytadi */}
        {q.pending ? <Tag tone="warn">Tekshirilmoqda</Tag> : essay ? null : <Tag tone={q.isCorrect ? "ok" : "bad"}>{q.isCorrect ? "Toʻgʻri" : "Xato"}</Tag>}
      </div>
      <div className="mt-1.5">{essay ? <p className="font-ds-serif text-[19px]">Esse</p> : <Markdown text={q.text} className={QUESTION_TEXT} />}</div>
      {essay ? <EssayReview q={q} /> : q.type === "TEXT" ? <TextAnswer q={q} /> : <OptionList q={q} />}
      {q.explanation && <p className="mt-3 whitespace-pre-line break-words border-l-[3px] border-ds-line pl-3 text-ds-sm text-ds-ink2">{q.explanation}</p>}
    </Card>
  );
}

function TextAnswer({ q }: { q: ResultQuestion }) {
  const mine = q.yourText?.trim();
  return (
    <p className="mt-2 break-words text-[14.5px]">
      {mine ? (
        <>
          Sizning javobingiz: <b className={cx("font-[650]", q.isCorrect ? "text-ds-brand-ink" : "text-ds-pen")}>{mine}</b>
          {!q.isCorrect && ". "}
        </>
      ) : (
        "Javob bermagansiz. "
      )}
      {!q.isCorrect && q.correctText && (
        <>
          Toʻgʻri javob: <b className="font-[650] text-ds-brand-ink">{q.correctText}</b>
        </>
      )}
    </p>
  );
}

function OptionList({ q }: { q: ResultQuestion }) {
  return (
    <>
      <ul className="mt-2 flex flex-col gap-0.5">
        {q.options.map((o, i) => {
          const correct = q.correctOptionIds.includes(o.id);
          const mine = q.yourOptionIds.includes(o.id);
          return (
            <li
              key={o.id}
              className={cx(
                "flex items-baseline gap-2.5 rounded-ds-chip px-3 py-2",
                correct ? "bg-ds-soft font-semibold text-ds-brand-ink" : mine ? "bg-ds-pen-soft font-semibold text-ds-pen" : "text-ds-ink2",
              )}
            >
              <span className="w-4 flex-none font-[650]">{letter(i)}</span>
              <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3">
                <span className={cx("min-w-0 break-words", mine && !correct && "line-through")}>{o.text}</span>
                {mine ? <span className="text-ds-xs font-semibold">sizning javobingiz</span> : correct ? <span className="sr-only">toʻgʻri javob</span> : null}
              </span>
            </li>
          );
        })}
      </ul>
      {q.yourOptionIds.length === 0 && <p className="mt-2 text-[14.5px]">Javob bermagansiz.</p>}
    </>
  );
}
