import { formatScore } from "@onatili/shared";
import { IconButton, Progress, Steps } from "@onatili/ui";
import { Grid3x3 } from "lucide-react";
import type { RefObject } from "react";

/** Shundan koʻp savolda alohida chiziqchalar tor ekranga sigʻmaydi: bitta yaxlit chiziq */
const MAX_STEPS = 20;

/** Nechanchi savol, test nomi, savol bali, qolgan vaqt va savollar roʻyxati tugmasi */
export function AttemptHead({
  title,
  index,
  total,
  answered,
  points,
  timerRef,
  onMap,
}: {
  title: string;
  index: number;
  total: number;
  answered: number;
  points: number | null;
  /** Vaqt cheklanmagan testda null */
  timerRef: RefObject<HTMLSpanElement> | null;
  onMap: () => void;
}) {
  const progress = `${total} ta savoldan ${answered} tasiga javob berilgan`;
  return (
    // Sahifa fonida boʻsh chiziqcha karta ichidagidan toʻqroq boʻlmasa koʻrinmaydi
    <header className="flex flex-col gap-2.5 [&_.bg-ds-track]:bg-ds-well">
      <div className="flex items-center gap-2.5 pl-1">
        <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2.5">
          <p className="flex-none font-[650]">
            {index + 1} / {total}
          </p>
          <p className="flex min-w-0 max-w-full text-ds-sm text-ds-ink2">
            <span className="truncate">{title}</span>
            {points !== null && <span className="flex-none whitespace-pre">, {formatScore(points)} ball</span>}
          </p>
        </div>
        {timerRef && (
          <span
            role="timer"
            className="inline-flex h-7 flex-none items-center whitespace-nowrap rounded-full bg-ds-gold-soft px-2.5 text-ds-sm font-semibold text-ds-gold"
          >
            <span ref={timerRef} className="peer data-[low=true]:text-ds-pen" />
            <span className="whitespace-pre peer-data-[low=true]:text-ds-pen"> qoldi</span>
          </span>
        )}
        <IconButton label="Savollar roʻyxati" fill onClick={onMap}>
          <Grid3x3 size={20} aria-hidden="true" />
        </IconButton>
      </div>
      {total <= MAX_STEPS ? <Steps total={total} current={answered} label={progress} /> : <Progress value={answered / total} label={progress} />}
    </header>
  );
}
