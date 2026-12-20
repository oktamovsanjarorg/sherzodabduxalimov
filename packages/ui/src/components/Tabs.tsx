import type { KeyboardEvent, ReactNode } from "react";
import { cx, FOCUS } from "./cx";

export interface TabOption<T extends string> {
  value: T;
  label: ReactNode;
}

/**
 * Kompyuterda sahifa bo'limlari: tagi chiziqli. Ko'pi bilan 5 ta, nomi ot ("Xodimlar"). Telefonda `Segment`:
 * bir sahifada ikkalasi birga ishlatilmaydi. ← → tugmalari keyingisiga o'tkazadi.
 */
export function Tabs<T extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: {
  label: string;
  options: readonly TabOption<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  const move = (e: KeyboardEvent, i: number) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = options[(i + step + options.length) % options.length];
    if (!next) return;
    onChange(next.value);
    (e.currentTarget.parentElement?.children[options.indexOf(next)] as HTMLElement | undefined)?.focus();
  };
  return (
    <div role="tablist" aria-label={label} className={cx("flex gap-[22px] overflow-x-auto border-b border-ds-line [scrollbar-width:none]", className)}>
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => move(e, i)}
            className={cx(
              "min-h-ds-tap whitespace-nowrap pb-px text-[14.5px] font-semibold",
              on ? "text-ds-ink shadow-[inset_0_-2.5px_0_rgb(var(--ds-deep))]" : "text-ds-ink2",
              FOCUS,
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
