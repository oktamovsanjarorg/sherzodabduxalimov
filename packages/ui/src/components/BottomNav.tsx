import type { ReactNode } from "react";
import { Dot } from "./bits";
import { cx, FOCUS } from "./cx";

export interface NavItem<T extends string> {
  key: T;
  label: string;
  icon: ReactNode;
  /** Son belgisi (masalan, oʻqilmagan xabar) */
  badge?: number;
}

/** Pastki menyu: 3–5 tab. Yoʻnaltirishni ilova oʻzi qiladi (`onChange`): paket router'ga bogʻlanmagan */
export function BottomNav<T extends string>({
  items,
  active,
  onChange,
  label = "Asosiy menyu",
}: {
  items: readonly NavItem<T>[];
  active: T;
  onChange: (key: T) => void;
  label?: string;
}) {
  return (
    <nav aria-label={label} className="flex border-t border-ds-line bg-ds-paper px-1 pb-[max(10px,env(safe-area-inset-bottom))] pt-1.5 font-ds">
      {items.map((it) => {
        const on = it.key === active;
        return (
          <button
            key={it.key}
            type="button"
            aria-current={on ? "page" : undefined}
            onClick={() => onChange(it.key)}
            className={cx(
              "relative flex min-h-ds-tap flex-1 flex-col items-center justify-center gap-[3px] rounded-ds-chip text-ds-nav font-semibold",
              on ? "text-ds-brand-ink" : "text-ds-ink2",
              FOCUS,
            )}
          >
            {it.icon}
            {it.label}
            {it.badge ? <Dot count={it.badge} className="absolute -top-[3px] right-[calc(50%-22px)]" /> : null}
          </button>
        );
      })}
    </nav>
  );
}
