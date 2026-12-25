import { formatScore } from "@onatili/shared";
import { cx, IconButton, Search } from "@onatili/ui";
import { X } from "lucide-react";
import type { ReactNode } from "react";

/**
 * Testlar sahifalarining tanasi: yangi dizayn shrifti va oraliqlari. Chetni karkas (shell/Layout) beradi; manfiy margin uni
 * packages/ui Page bilan tenglaydi (telefonda 14px, kompyuterda 30px). Karkas bu sahifalarga chet bermay qoʻysa, Pageʼga almashtiriladi
 */
export function SinovBody({ children }: { children: ReactNode }) {
  return (
    <div className="-mx-0.5 -mt-3 flex min-w-0 flex-col gap-3 font-ds text-ds-base text-ds-ink [font-variant-numeric:tabular-nums] md:-mt-1.5 md:gap-4">
      {children}
    </div>
  );
}

/** Qidiruv: fokus ramkasi ichki maydonda emas, butun qatorda; 320px da izoh matni kesilmaydi */
export const SEARCH_LOOK =
  "focus-within:ring-2 focus-within:ring-ds-brand/50 [&_input]:!ring-0 [&_input]:!ring-offset-0 max-[374px]:[&_input]:placeholder:text-[14px]";

/** Qidiruv (packages/ui Search) va yozilganini tozalash tugmasi */
export function FindBox({ value, onChange, label, className }: { value: string; onChange: (v: string) => void; label: string; className?: string }) {
  return (
    <div className={cx("relative", className)}>
      <Search
        label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        enterKeyHint="search"
        autoComplete="off"
        className={cx(SEARCH_LOOK, value && "pr-11")}
      />
      {value && (
        <IconButton label="Tozalash" className="!absolute right-0 top-0 !text-ds-ink2" onClick={() => onChange("")}>
          <X size={16} aria-hidden="true" />
        </IconButton>
      )}
    </div>
  );
}

export interface Bar {
  label: string;
  value: number;
  suffix?: string;
}

/** Yotiq ustunlar. Nom ustuni eng uzun nomga qarab kengayadi: «Sertifikatsiz» chiziq ustiga chiqmaydi */
export function Bars({ items, max, warn }: { items: Bar[]; max?: number; warn?: boolean }) {
  const top = max ?? Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2.5">
      {items.map((b) => (
        <li key={b.label} className="contents">
          <span className="whitespace-nowrap">{b.label}</span>
          <span className="h-2 overflow-hidden rounded bg-ds-track">
            <i className={cx("block h-full rounded", warn && b.value < 50 ? "bg-ds-pen" : "bg-ds-brand")} style={{ width: `${(b.value / top) * 100}%` }} />
          </span>
          <b className="whitespace-nowrap text-right font-[650]">
            {formatScore(b.value)}
            {b.suffix ?? ""}
          </b>
        </li>
      ))}
    </ul>
  );
}
