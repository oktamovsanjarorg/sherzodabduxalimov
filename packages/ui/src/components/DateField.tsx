import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { addDays, formatDay, MONTHS_UZ, tashkentToday, YMD_RE } from "@onatili/shared";
import { cx, FOCUS } from "./cx";

const WEEK = ["Du", "Se", "Ch", "Pa", "Ju", "Sh", "Ya"];
const pad = (n: number) => String(n).padStart(2, "0");

/** Oyning kunlari: dushanbadan boshlab, oldidan bo'sh kataklar bilan */
export function monthCells(year: number, month: number): (string | null)[] {
  const lead = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return [...Array<null>(lead).fill(null), ...Array.from({ length: days }, (_, i) => `${year}-${pad(month)}-${pad(i + 1)}`)];
}

interface CalendarProps {
  value: string;
  onPick: (ymd: string) => void;
  min?: string;
  max?: string;
  /** Davr tanlash: oraliq boʻyaladi, ikki cheti yumaloq belgilanadi */
  range?: { from: string; to: string };
}

/** Oy taqvimi. Kun bosilsa `onPick`; `min`/`max` dan tashqaridagi kun bosilmaydi */
export function Calendar({ value, onPick, min, max, range }: CalendarProps) {
  const today = tashkentToday();
  const [shown, setShown] = useState((YMD_RE.test(value) ? value : today).slice(0, 7));
  const [y, m] = shown.split("-").map(Number) as [number, number];
  const shift = (n: number) => setShown(addDays(`${shown}-01`, n > 0 ? 32 : -1).slice(0, 7));
  const off = (d: string) => (min !== undefined && d < min) || (max !== undefined && d > max);
  const arrow = cx("size-11 rounded-ds-ctl text-[18px] disabled:text-ds-faint", range && "bg-ds-soft", FOCUS);
  return (
    <>
      <div className="mb-2 flex items-center gap-1">
        <button type="button" aria-label="Oldingi oy" onClick={() => shift(-1)} className={arrow}>
          ‹
        </button>
        <span aria-live="polite" className={cx("flex-1 text-center text-[14.5px] font-semibold", range && "first-letter:uppercase")}>
          {range ? `${MONTHS_UZ[m - 1]} ${y}` : `${MONTHS_UZ[m - 1]}, ${y}`}
        </span>
        <button type="button" aria-label="Keyingi oy" disabled={!!range && !!max && shown >= max.slice(0, 7)} onClick={() => shift(1)} className={arrow}>
          ›
        </button>
      </div>
      <div className="grid grid-cols-7 text-center text-ds-xs text-ds-ink2">
        {WEEK.map((w) => (
          <span key={w}>{w}</span>
        ))}
      </div>
      <div className={cx("grid grid-cols-7", range && "gap-y-1")}>
        {monthCells(y, m).map((d, i) =>
          d === null ? (
            <span key={`e${i}`} />
          ) : range ? (
            <RangeDay key={d} d={d} range={range} today={today} disabled={off(d)} onPick={onPick} />
          ) : (
            <button
              key={d}
              type="button"
              disabled={off(d)}
              aria-pressed={d === value}
              aria-label={formatDay(d, { today, weekday: true })}
              onClick={() => onPick(d)}
              className={cx(
                "h-11 rounded-ds-ctl text-[14.5px] font-[550] disabled:text-ds-faint",
                d === value ? "bg-ds-brand text-white" : d === today ? "bg-ds-soft" : "",
                FOCUS,
              )}
            >
              {Number(d.slice(8))}
            </button>
          ),
        )}
      </div>
    </>
  );
}

/** Davr taqvimidagi kun: oraliq uzluksiz tasma, chetlarida toʻla doira */
function RangeDay({
  d,
  range: { from, to },
  today,
  disabled,
  onPick,
}: {
  d: string;
  range: { from: string; to: string };
  today: string;
  disabled: boolean;
  onPick: (d: string) => void;
}) {
  const edge = d === from || d === to;
  const inside = d >= from && d <= to;
  return (
    <span className="relative grid h-10 place-items-center">
      {/* Chetdagi kunda tasma doiraning yarmigacha */}
      {inside && from !== to && (
        <span aria-hidden="true" className={cx("absolute inset-y-0 bg-ds-soft", d === from ? "left-1/2" : "left-0", d === to ? "right-1/2" : "right-0")} />
      )}
      <button
        type="button"
        disabled={disabled}
        aria-pressed={edge}
        aria-label={formatDay(d, { today, weekday: true })}
        onClick={() => onPick(d)}
        className={cx(
          "relative h-10 w-full rounded-full text-[14.5px] font-[550] disabled:text-ds-faint",
          edge && "!w-10 bg-ds-brand font-bold text-white",
          FOCUS,
        )}
      >
        {Number(d.slice(8))}
      </button>
    </span>
  );
}

/**
 * Sana maydoni: brauzerning `<input type="date">` i emas (u tilga qarab `12/18/2026` ko'rsatadi, B-05).
 * Qiymat "YYYY-MM-DD"; ko'rinishi "18-dekabr". Esc yopadi.
 * `inline`: taqvim ustiga chiqmaydi, ostida ochiladi (pastki oyna ichida kesilib qolmasin). `markToday`: "25-dekabr (bugun)".
 */
export function DateField({
  label,
  value,
  onChange,
  min,
  max,
  error,
  placeholder = "Sanani tanlang",
  inline,
  markToday,
}: {
  label: ReactNode;
  value: string;
  onChange: (ymd: string) => void;
  min?: string;
  max?: string;
  error?: ReactNode;
  placeholder?: string;
  inline?: boolean;
  markToday?: boolean;
}) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const today = tashkentToday();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onDown = (e: MouseEvent) => root.current && !root.current.contains(e.target as Node) && setOpen(false);
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onDown);
    };
  }, [open]);

  return (
    <div ref={root} className="relative flex flex-col gap-1.5">
      <span id={`${id}-l`} className="text-ds-sm font-semibold text-ds-ink2">
        {label}
      </span>
      <button
        type="button"
        aria-labelledby={`${id}-l ${id}-v`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-invalid={error ? true : undefined}
        onClick={() => setOpen((o) => !o)}
        className={cx(
          "min-h-[48px] w-full rounded-ds-ctl border-[1.5px] bg-ds-paper px-3.5 py-3 text-left text-[16px]",
          error ? "border-ds-pen" : "border-ds-line",
          FOCUS,
        )}
      >
        <span id={`${id}-v`} className={value ? "text-ds-ink" : "text-ds-faint"}>
          {YMD_RE.test(value) ? `${formatDay(value, { today })}${markToday && value === today ? " (bugun)" : ""}` : placeholder}
        </span>
      </button>
      {error ? (
        <span role="alert" className="text-ds-sm text-ds-pen">
          {error}
        </span>
      ) : null}
      {open ? (
        <div
          role="dialog"
          aria-label={`${label}: sana tanlash`}
          className={cx(
            "w-[300px] max-w-full rounded-ds-card border border-ds-line bg-ds-paper p-3",
            !inline && "absolute left-0 top-full z-40 mt-1 shadow-lg",
          )}
        >
          <Calendar
            value={value}
            min={min}
            max={max}
            onPick={(d) => {
              onChange(d);
              setOpen(false);
            }}
          />
        </div>
      ) : null}
    </div>
  );
}
