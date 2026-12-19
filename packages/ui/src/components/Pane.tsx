import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "./cx";
import { SurfaceContext } from "./surface";

/** Yonma-yon ustun (ro'yxat, tafsilot, kontekst). Har ustun o'zi suriladi, sahifa emas: balandlikni ota-element beradi */
export function Pane({
  title,
  actions,
  className,
  children,
  ...rest
}: Omit<HTMLAttributes<HTMLElement>, "title"> & { title?: ReactNode; actions?: ReactNode }) {
  return (
    <section {...rest} className={cx("flex min-h-0 min-w-0 flex-col overflow-hidden rounded-ds-card bg-ds-paper", className)}>
      {title || actions ? (
        <header className="flex items-center gap-2.5 border-b border-ds-line px-4 py-3.5">
          <h2 className="min-w-0 flex-1 text-ds-h2 font-[650]">{title}</h2>
          {actions}
        </header>
      ) : null}
      <SurfaceContext.Provider value="paper">
        <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-4">{children}</div>
      </SurfaceContext.Provider>
    </section>
  );
}

/** Raqamli ko'rsatkich: serif raqam, ostida nimaga nisbatan ("o'tgan oy 88%"). Bezak, belgi, rangli fon yo'q */
export function Stat({ value, label, note, big, className }: { value: ReactNode; label: ReactNode; note?: ReactNode; big?: boolean; className?: string }) {
  return (
    <div className={cx("flex flex-col gap-1", className)}>
      <span className="text-ds-sm font-semibold text-ds-ink2">{label}</span>
      <span className={cx("font-ds-serif font-semibold leading-none", big ? "text-[40px]" : "text-[30px]")}>{value}</span>
      {note ? <span className="text-ds-sm text-ds-ink2">{note}</span> : null}
    </div>
  );
}
