import type { ReactNode } from "react";
import { cx, FOCUS } from "./cx";
import { useSurface } from "./surface";

export interface Option<T extends string> {
  value: T;
  label: ReactNode;
  /** Chips: nom yonidagi son */
  count?: number;
}
interface ChoiceProps<T extends string> {
  /** Ekran oʻquvchisi uchun: nimani tanlayapti */
  label: string;
  options: readonly Option<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}

/** Yagona tab: 2–4 ta teng boʻlak, bittasi tanlangan */
export function Segment<T extends string>({ label, options, value, onChange, className }: ChoiceProps<T>) {
  return (
    <div role="radiogroup" aria-label={label} className={cx("flex gap-0.5 rounded-ds-ctl bg-ds-well p-[3px]", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={cx(
            "grid min-h-[40px] flex-1 place-items-center whitespace-nowrap rounded-ds-chip px-2 text-[14px] font-semibold",
            o.value === value ? "bg-ds-paper text-ds-ink" : "text-ds-ink2",
            FOCUS,
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Filtr: yonma-yon yumaloq tugmalar, sigʻmasa yonga suriladi. Tanlangani toʻq yashil */
export function Chips<T extends string>({ label, options, value, onChange, className }: ChoiceProps<T>) {
  const onPaper = useSurface() === "paper";
  return (
    <div role="radiogroup" aria-label={label} className={cx("flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", className)}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={cx(
              "inline-flex h-10 flex-none items-center gap-1.5 whitespace-nowrap rounded-full px-[13px] text-[14px] font-[550]",
              on ? "bg-ds-deep text-white" : onPaper ? "bg-ds-soft" : "bg-ds-paper",
              FOCUS,
            )}
          >
            {o.label}
            {o.count !== undefined ? <span className="font-medium opacity-70">{o.count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
