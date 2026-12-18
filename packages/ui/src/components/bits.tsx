import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "./cx";
import { useSurface } from "./surface";

type Tone = "ok" | "bad" | "warn" | "mute" | "ai";
const TAG: Record<Tone, string> = {
  ok: "bg-ds-soft text-ds-brand-ink",
  bad: "bg-ds-pen-soft text-ds-pen",
  warn: "bg-ds-gold-soft text-ds-gold",
  mute: "bg-ds-mute text-ds-ink2",
  // AI: qalam, uzuq ramka (rangdan tashqari shakl bilan ham farqlanadi)
  ai: "border-[1.5px] border-dashed border-ds-pencil text-ds-pencil",
};

/** Belgi: faqat eʼtibor kerak boʻlsa. Hammasi joyida boʻlsa, belgi qoʻyilmaydi */
export function Tag({ tone = "ok", className, children }: { tone?: Tone; className?: string; children: ReactNode }) {
  return (
    <span className={cx("inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-full px-[9px] text-ds-xs font-semibold", TAG[tone], className)}>
      {children}
    </span>
  );
}

/** Son belgisi (yangi xabar, navbat): qizil fon, oq son */
export function Dot({ count, className }: { count: number; className?: string }) {
  if (count <= 0) return null;
  return (
    <span
      className={cx("inline-grid h-[19px] min-w-[19px] place-items-center rounded-full bg-ds-pen-fill px-[5px] text-ds-nav font-bold text-white", className)}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

/** Ismning birinchi harfi doirada */
export function Avatar({ name, size = "md", className }: { name: string; size?: "md" | "lg"; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "grid flex-none place-items-center rounded-full bg-ds-soft font-[650] text-ds-brand-ink",
        size === "lg" ? "size-14 text-[21px]" : "size-10 text-[15px]",
        className,
      )}
    >
      {[...name.trim()][0]?.toUpperCase() ?? "?"}
    </span>
  );
}

/** Qadamlar: `current` (1 dan) gacha boʻyalgan chiziqchalar */
export function Steps({ total, current, label }: { total: number; current: number; label?: string }) {
  return (
    <div role="img" aria-label={label ?? `${total} qadamdan ${current}-qadam`} className="flex gap-1.5">
      {Array.from({ length: total }, (_, i) => (
        <i key={i} className={cx("h-1 flex-1 rounded-sm", i < current ? "bg-ds-brand-ink" : "bg-ds-track")} />
      ))}
    </div>
  );
}

/** Oʻsish chizigʻi: 0..1 */
export function Progress({ value, low, label }: { value: number; low?: boolean; label: string }) {
  const v = Math.min(1, Math.max(0, value));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(v * 100)}
      className="h-2 overflow-hidden rounded bg-ds-track"
    >
      <i className={cx("block h-full rounded", low ? "bg-ds-pen" : "bg-ds-brand-ink")} style={{ width: `${v * 100}%` }} />
    </div>
  );
}

const NOTE = { warn: "bg-ds-gold-soft text-ds-gold-ink", bad: "bg-ds-pen-soft text-ds-pen-ink", ok: "bg-ds-soft text-ds-brand-ink" };

/** Eslatma: sariq (ogohlantirish), qizil (xato) yoki yashil (bajarildi) */
export function Note({ tone = "warn", className, children, ...rest }: HTMLAttributes<HTMLDivElement> & { tone?: keyof typeof NOTE }) {
  return (
    <div role={tone === "bad" ? "alert" : "status"} {...rest} className={cx("rounded-ds-ctl px-[13px] py-[11px] text-[14px]", NOTE[tone], className)}>
      {children}
    </div>
  );
}

/** Yuklanish oʻrnidagi kulrang chiziq. Eni va boʻyi `className` bilan (w-2/5, h-[26px]) */
export function Skeleton({ className }: { className?: string }) {
  const deep = useSurface() === "deep";
  return <div aria-hidden="true" className={cx("h-4 animate-pulse rounded-[10px]", deep ? "bg-white/25" : "bg-ds-well", className)} />;
}
