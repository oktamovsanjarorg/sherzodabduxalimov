import type { ReactNode } from "react";
import { fmtScore } from "./Bands";
import { cx } from "./cx";
import { useSurface } from "./surface";

const SCORE = {
  md: { num: "text-[22px]", max: "text-[13px]" },
  lg: { num: "text-ds-score", max: "text-[16px]" },
  xl: { num: "text-ds-score-lg", max: "text-[22px]" },
} as const;

/**
 * Ball. Ustoz bahosi siyohda (toʻq, toʻla); AI taxmini qalamda (kulrang, ostida uzuq chiziq).
 * AI hech qachon yakuniy baho qoʻymaydi: ikkalasi hech qachon bir xil koʻrinmaydi.
 */
export function Score({ value, max, ai, size = "md", className }: { value: number; max: number; ai?: boolean; size?: keyof typeof SCORE; className?: string }) {
  const deep = useSurface() === "deep";
  const s = SCORE[size];
  return (
    <span
      role="img"
      aria-label={`${ai ? "AI taxmini" : "Ustoz bahosi"}: ${fmtScore(value)} / ${fmtScore(max)}`}
      data-variant={ai ? "ai" : "ink"}
      className={cx(
        "inline-flex items-baseline gap-0.5 whitespace-nowrap font-ds-serif font-semibold leading-none tracking-[-0.01em]",
        s.num,
        ai && "border-b-[1.5px] border-dashed border-ds-pencil pb-0.5 text-ds-pencil",
        className,
      )}
    >
      {fmtScore(value)}
      <small className={cx("font-ds font-medium leading-none", s.max, ai ? "text-ds-pencil" : deep ? "text-white/75" : "text-ds-ink2")}>/{fmtScore(max)}</small>
    </span>
  );
}

/** Ustoz soʻzi (siyoh): chapda toʻla chiziq, serif shrift, ostida ism va vaqt */
export function TeacherNote({ who, when, className, children }: { who: string; when?: string; className?: string; children: ReactNode }) {
  return (
    <figure data-variant="ink" className={cx("border-l-[3px] border-solid border-ds-siyoh py-0.5 pl-3", className)}>
      <blockquote className="whitespace-pre-line font-ds-serif text-ds-note">{children}</blockquote>
      <figcaption className="mt-1 text-ds-xs font-semibold text-ds-ink2">{when ? `${who}, ${when}` : who}</figcaption>
    </figure>
  );
}

/** AI taxmini (qalam): chapda uzuq chiziq, kulrang. `label` berilmasa «AI taxmini» yozuvi chiqadi */
export function AiNote({ label = "AI taxmini", className, children }: { label?: string | null; className?: string; children: ReactNode }) {
  return (
    <div data-variant="ai" className={cx("border-l-[3px] border-dashed border-ds-pencil py-0.5 pl-3 text-[14.5px] text-ds-ink2", className)}>
      {label ? <span className="mb-0.5 block text-ds-xs font-semibold text-ds-pencil">{label}</span> : null}
      <p className="whitespace-pre-line">{children}</p>
    </div>
  );
}
