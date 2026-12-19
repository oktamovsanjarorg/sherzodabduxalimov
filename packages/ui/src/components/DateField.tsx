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

/**
 * Sana maydoni: brauzerning `<input type="date">` i emas (u tilga qarab `12/18/2026` ko'rsatadi, B-05).
 * Qiymat "YYYY-MM-DD"; ko'rinishi "18-dekabr". Esc yopadi.
 */
export function DateField({
  label,
  value,
  onChange,
  min,
  max,
  error,
  placeholder = "Sanani tanlang",
}: {
  label: ReactNode;
  value: string;
  onChange: (ymd: string) => void;
  min?: string;
  max?: string;
  error?: ReactNode;
  placeholder?: string;
}) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const today = tashkentToday();
  const base = YMD_RE.test(value) ? value : today;
  const [shown, setShown] = useState(base.slice(0, 7));
  const [y, m] = shown.split("-").map(Number) as [number, number];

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

  const shift = (n: number) => setShown(addDays(`${shown}-01`, n > 0 ? 32 : -1).slice(0, 7));
  const off = (d: string) => (min !== undefined && d < min) || (max !== undefined && d > max);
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
          {YMD_RE.test(value) ? formatDay(value, { today }) : placeholder}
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
          className="absolute left-0 top-full z-40 mt-1 w-[300px] max-w-full rounded-ds-card border border-ds-line bg-ds-paper p-3 shadow-lg"
        >
          <div className="mb-2 flex items-center gap-1">
            <button type="button" aria-label="Oldingi oy" onClick={() => shift(-1)} className={cx("size-11 rounded-ds-ctl text-[18px]", FOCUS)}>
              ‹
            </button>
            <span aria-live="polite" className="flex-1 text-center text-[14.5px] font-semibold">
              {MONTHS_UZ[m - 1]}, {y}
            </span>
            <button type="button" aria-label="Keyingi oy" onClick={() => shift(1)} className={cx("size-11 rounded-ds-ctl text-[18px]", FOCUS)}>
              ›
            </button>
          </div>
          <div className="grid grid-cols-7 text-center text-ds-xs text-ds-ink2">
            {WEEK.map((w) => (
              <span key={w}>{w}</span>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {monthCells(y, m).map((d, i) =>
              d === null ? (
                <span key={`e${i}`} />
              ) : (
                <button
                  key={d}
                  type="button"
                  disabled={off(d)}
                  aria-pressed={d === value}
                  aria-label={formatDay(d, { today, weekday: true })}
                  onClick={() => {
                    onChange(d);
                    setOpen(false);
                  }}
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
        </div>
      ) : null}
    </div>
  );
}
