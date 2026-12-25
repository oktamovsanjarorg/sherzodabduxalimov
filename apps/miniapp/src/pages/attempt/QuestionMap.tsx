import type { AttemptQuestion } from "@onatili/shared";
import { Button, Sheet, cx } from "@onatili/ui";
import { isAnswered, type Answers } from "./useAttempt";

/** Savollar roʻyxati: javob berilgani boʻyalgan, hozirgisi halqada */
export function QuestionMap({
  open,
  questions,
  answers,
  current,
  onPick,
  onClose,
  onSubmit,
}: {
  open: boolean;
  questions: AttemptQuestion[];
  answers: Answers;
  current: number;
  onPick: (i: number) => void;
  onClose: () => void;
  onSubmit: () => void;
}) {
  const answered = questions.filter((q) => isAnswered(answers[q.id])).length;
  return (
    <Sheet open={open} onClose={onClose} title={`Javob berilgan: ${answered} / ${questions.length}`}>
      <div className="-mx-1 grid max-h-[50vh] grid-cols-6 gap-2 overflow-y-auto p-1">
        {questions.map((q, i) => {
          const done = isAnswered(answers[q.id]);
          return (
            <button
              key={q.id}
              type="button"
              aria-label={`${i + 1}-savol, ${done ? "javob berilgan" : "javobsiz"}`}
              aria-current={i === current ? "step" : undefined}
              onClick={() => onPick(i)}
              className={cx(
                "h-11 rounded-ds-ctl text-ds-sm font-[650]",
                done ? "bg-ds-brand text-white" : "bg-ds-soft text-ds-ink2",
                i === current && "ring-2 ring-ds-brand-ink ring-offset-2 ring-offset-ds-paper",
              )}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
      <div className="flex gap-2">
        <Button variant="sec" onClick={onClose}>
          Yopish
        </Button>
        <Button full onClick={onSubmit}>
          Testni yakunlash
        </Button>
      </div>
    </Sheet>
  );
}
