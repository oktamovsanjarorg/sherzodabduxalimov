import type { AttemptQuestion, PassageView } from "@onatili/shared";
import { Card } from "@onatili/ui";
import { BookOpenText } from "lucide-react";
import { useState } from "react";
import { Markdown } from "../../components/Markdown";
import { QUESTION_TEXT } from "./styles";

const HINT: Partial<Record<AttemptQuestion["type"], string>> = {
  MULTIPLE: "Bir nechta javob tanlang",
  TEXT: "Javobni yozing",
  ESSAY: "Esse: ustoz rasmiy mezon (24 ball) boʻyicha baholaydi",
};

/** Savol matni (kitob shriftida), rasmi va u tayanadigan umumiy matn */
export function QuestionCard({
  q,
  passageIsNew,
}: {
  q: AttemptQuestion;
  /** Oldingi savol boshqa matnga tegishli boʻlsa, matn ochiq koʻrsatiladi */ passageIsNew: boolean;
}) {
  const hint = HINT[q.type];
  return (
    <>
      {q.passage && <PassageCard passage={q.passage} defaultOpen={passageIsNew} />}
      <Card data-testid="question">
        <Markdown text={q.text} className={QUESTION_TEXT} />
        {hint && <p className="mt-2 text-ds-sm font-semibold text-ds-brand-ink">{hint}</p>}
        {q.imageUrl && <img src={q.imageUrl} alt="Savol rasmi" className="mt-3 w-full rounded-ds-ctl" />}
      </Card>
    </>
  );
}

/** Umumiy matn (oʻqish matni, sheʼr, gʻazal): yigʻiladigan karta */
function PassageCard({ passage, defaultOpen }: { passage: PassageView; defaultOpen: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Card flush data-testid="passage">
      <button type="button" className="flex min-h-ds-tap w-full items-center gap-2 px-4 py-2 text-left" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <BookOpenText size={18} className="flex-none text-ds-brand-ink" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate font-semibold">{passage.title ?? "Matn"}</span>
        <span className="flex-none text-ds-sm font-semibold text-ds-brand-ink">{open ? "Yigʻish" : "Matnni ochish"}</span>
      </button>
      {open && (
        <div className="max-h-[50vh] overflow-y-auto border-t border-ds-line px-4 py-3">
          <Markdown text={passage.body} className="break-words font-ds-serif text-[17px] leading-[1.5] [&>:first-child]:mt-0 [&>:last-child]:mb-0" />
        </div>
      )}
    </Card>
  );
}
