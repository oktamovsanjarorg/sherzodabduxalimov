import type { ReactNode } from "react";
import { cx } from "./cx";

export interface FlowStep {
  label: ReactNode;
  /** Nechta qolgani ("12 ta qoldi") */
  left?: ReactNode;
}

/**
 * Sinovning qadamlari: bajarilgan (yashil chiziq), joriy (to'q ramka), kutayotgan (kulrang). `current` 0 dan.
 * Holat rangdan tashqari so'z bilan ham aytiladi (ekran o'quvchisi uchun).
 */
export function Flow({ steps, current, label }: { steps: readonly FlowStep[]; current: number; label: string }) {
  return (
    <ol aria-label={label} className="grid auto-cols-fr grid-flow-col gap-2.5">
      {steps.map((s, i) => {
        const state = i < current ? "done" : i === current ? "now" : "wait";
        return (
          <li
            key={i}
            aria-current={state === "now" ? "step" : undefined}
            className={cx(
              "flex min-w-0 flex-col gap-[3px] rounded-ds-ctl border-t-[3px] px-3.5 py-3",
              state === "done" && "border-ds-brand bg-ds-soft",
              state === "now" && "border-ds-deep bg-ds-paper shadow-[inset_0_0_0_1.5px_rgb(var(--ds-deep))]",
              state === "wait" && "border-ds-track bg-ds-mute text-ds-ink2",
            )}
          >
            <span className="sr-only">{state === "done" ? "Bajarilgan: " : state === "now" ? "Joriy: " : "Kutmoqda: "}</span>
            <span className="text-[14px] font-semibold">{s.label}</span>
            {s.left !== undefined ? <span className="text-ds-sm text-ds-ink2">{s.left}</span> : null}
          </li>
        );
      })}
    </ol>
  );
}
