import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "./cx";
import { SurfaceContext } from "./surface";

type Div = HTMLAttributes<HTMLElement>;

/** Sahifa: fon, shrift va chetdan 14px. Ilovaning eski sahifalari bilan yonma-yon yashay oladi */
export function Page({ className, children, ...rest }: Div) {
  return (
    <main
      {...rest}
      className={cx(
        "flex min-h-full flex-col gap-3 bg-ds-ground px-3.5 pb-4 pt-1 font-ds text-ds-base text-ds-ink antialiased [font-variant-numeric:tabular-nums]",
        className,
      )}
    >
      {children}
    </main>
  );
}

/** Sahifa nomi (serif) va ostidagi bir qator izoh; oʻngda ixtiyoriy amal */
export function PageHead({ title, sub, right }: { title: ReactNode; sub?: ReactNode; right?: ReactNode }) {
  return (
    <header className="flex items-center gap-2.5 px-1 pb-0.5 pt-1">
      <div className="min-w-0 flex-1">
        <h1 className="font-ds-serif text-ds-h1 font-semibold tracking-[-0.01em] lg:text-ds-h1-lg">{title}</h1>
        {sub ? <p className="text-ds-sm text-ds-ink2">{sub}</p> : null}
      </div>
      {right}
    </header>
  );
}

/** Karta. `flush`: ichki chetsiz (roʻyxat uchun) */
export function Card({ flush, className, children, ...rest }: Div & { flush?: boolean }) {
  return (
    <SurfaceContext.Provider value="paper">
      <section {...rest} className={cx("min-w-0 rounded-ds-card bg-ds-paper", flush ? "overflow-hidden" : "p-4", className)}>
        {children}
      </section>
    </SurfaceContext.Provider>
  );
}

/** Blok nomi va oʻngdagi havola (karta boshida) */
export function CardHead({ title, right, className }: { title: ReactNode; right?: ReactNode; className?: string }) {
  return (
    <div className={cx("mb-2.5 flex items-center justify-between gap-2.5", className)}>
      <h2 className="text-ds-h2 font-[650]">{title}</h2>
      {right}
    </div>
  );
}

/** Eng muhim javob yoki amal: toʻq yashil blok, sahifada koʻpi bilan bitta */
export function Hero({ className, children, ...rest }: Div) {
  return (
    <SurfaceContext.Provider value="deep">
      <section {...rest} className={cx("flex min-w-0 flex-col gap-2 rounded-ds-card bg-ds-deep p-[18px] text-white", className)}>
        {children}
      </section>
    </SurfaceContext.Provider>
  );
}

/** Pastdagi asosiy amal: barmoq yetadigan joyda */
export function Foot({ row, className, children, ...rest }: Div & { row?: boolean }) {
  return (
    <SurfaceContext.Provider value="paper">
      <div
        {...rest}
        className={cx(
          "mt-auto flex gap-2 border-t border-ds-line bg-ds-paper px-3.5 pb-[max(14px,env(safe-area-inset-bottom))] pt-2.5",
          !row && "flex-col",
          className,
        )}
      >
        {children}
      </div>
    </SurfaceContext.Provider>
  );
}
