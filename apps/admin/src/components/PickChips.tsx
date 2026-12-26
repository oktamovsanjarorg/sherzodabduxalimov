import { cx } from "@onatili/ui";
import type { ReactNode } from "react";
import { FOCUS } from "./PanelUi";

export const toggled = <T,>(list: readonly T[], v: T): T[] => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

/** Nomli tanlov: yumaloq tugmalar, sigʻmagani keyingi qatorga oʻtadi (yonga surilmaydi) */
export function PickChips<T extends string>({
  label,
  options,
  selected,
  onPick,
}: {
  label: string;
  options: readonly { value: T; label: ReactNode }[];
  selected: readonly T[];
  onPick: (v: T) => void;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-[14px] text-ds-ink2">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const on = selected.includes(o.value);
          return (
            <button
              key={o.value}
              type="button"
              aria-pressed={on}
              onClick={() => onPick(o.value)}
              className={cx(
                "min-h-[40px] max-w-full truncate rounded-full px-3.5 text-[15px]",
                on ? "bg-ds-brand text-white" : "bg-ds-soft text-ds-ink",
                FOCUS,
              )}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
