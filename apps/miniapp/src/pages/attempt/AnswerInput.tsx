import { ESSAY_REQUIREMENTS, type AttemptQuestion } from "@onatili/shared";
import { Input, Textarea, cx } from "@onatili/ui";
import { useState } from "react";
import { letter } from "./styles";
import type { Answer } from "./useAttempt";

interface Props {
  q: AttemptQuestion;
  answer: Answer | undefined;
  onChoose: (id: string) => void;
  onText: (v: string) => void;
  milliy: boolean;
}

/** Javob joyi savol turiga qarab: variantlar, qisqa javob yoki esse */
export function AnswerInput({ q, answer, onChoose, onText, milliy }: Props) {
  if (q.type === "ESSAY") return <EssayInput initial={answer?.textAnswer ?? ""} onText={onText} milliy={milliy} />;
  if (q.type === "TEXT") {
    return (
      <Input
        aria-label="Javobingiz"
        className="!min-h-[56px] scroll-mb-24 !rounded-ds-card font-semibold"
        placeholder="Javobingizni yozing"
        defaultValue={answer?.textAnswer ?? ""}
        onChange={(e) => onText(e.target.value)}
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="done"
      />
    );
  }
  return <Options q={q} chosen={answer?.optionIds ?? []} onChoose={onChoose} />;
}

/** Bitta javob: doira belgi; bir nechta javob: katak belgi (farqi shakldan ham koʻrinadi) */
function Options({ q, chosen, onChoose }: { q: AttemptQuestion; chosen: string[]; onChoose: (id: string) => void }) {
  const single = q.type === "SINGLE";
  return (
    <div className="flex flex-col gap-2.5" role={single ? "radiogroup" : "group"} aria-label="Javob variantlari">
      {q.options.map((o, i) => {
        const selected = chosen.includes(o.id);
        return (
          <button
            key={o.id}
            type="button"
            role={single ? "radio" : "checkbox"}
            aria-checked={selected}
            onClick={() => onChoose(o.id)}
            className={cx(
              "flex min-h-ds-row w-full items-center gap-3 rounded-ds-card border-2 bg-ds-paper px-3.5 py-3 text-left transition-colors active:opacity-80",
              "outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-brand-ink",
              selected ? "border-ds-brand-ink" : "border-transparent",
            )}
          >
            <span
              className={cx(
                "grid size-8 flex-none place-items-center text-ds-sm font-[650]",
                single ? "rounded-full" : "rounded-ds-chip",
                selected ? "bg-ds-brand text-white" : "bg-ds-soft text-ds-brand-ink",
              )}
            >
              {letter(i)}
            </span>
            <span className="min-w-0 flex-1 break-words">{o.text}</span>
          </button>
        );
      })}
    </div>
  );
}

const countWords = (t: string) => (t.trim().match(/\S+/g) ?? []).length;

function EssayInput({ initial, onText, milliy }: { initial: string; onText: (v: string) => void; milliy: boolean }) {
  const [words, setWords] = useState(() => countWords(initial));
  return (
    <>
      {milliy && (
        <details className="rounded-ds-card bg-ds-paper px-4 py-3 text-ds-sm">
          <summary className="cursor-pointer font-semibold text-ds-brand-ink">Esse talablari (rasmiy mezon)</summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            {ESSAY_REQUIREMENTS.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ol>
          <p className="mt-2 text-ds-ink2">100 soʻzdan kam yoki mavzuga mos boʻlmasa, 2 ball. Toʻliq kirillcha yoki faqat kirish qismi boʻlsa, 0 ball.</p>
        </details>
      )}
      <div>
        <Textarea
          aria-label="Esse matni"
          className="!min-h-[50vh] scroll-mb-24 !resize-y !rounded-ds-card leading-relaxed"
          placeholder="Esseni shu yerga yozing. Yozganingiz avtomatik saqlanib boradi."
          defaultValue={initial}
          onChange={(e) => {
            setWords(countWords(e.target.value));
            onText(e.target.value);
          }}
          spellCheck={false}
        />
        <p className="mt-1 px-1 text-ds-sm font-semibold text-ds-ink2">{words} ta soʻz</p>
      </div>
    </>
  );
}
