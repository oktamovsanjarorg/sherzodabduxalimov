import type { MouseEvent, ReactNode } from "react";
import { cx, FOCUS } from "./cx";

/** Roʻyxat: qatorlar orasida chiziq. Odatda `<Card flush>` ichida */
export function List({ className, children }: { className?: string; children: ReactNode }) {
  return <ul className={cx("flex flex-col", className)}>{children}</ul>;
}

export const Chevron = () => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    aria-hidden="true"
    className="flex-none text-ds-faint"
  >
    <path d="m9 6 6 6-6 6" />
  </svg>
);

export interface RowProps {
  title: ReactNode;
  sub?: ReactNode;
  /** Chapdagi belgi, avatar yoki daraja (30px dan katta boʻlsa, joy shunga qarab kengayadi). Darajali qatorda chiziq chetdan boshlanadi */
  icon?: ReactNode;
  /** Oʻngdagi qiymat: son, belgi yoki tugma */
  value?: ReactNode;
  /** Bosilsa boshqa ekranga oʻtadi: oʻq chiziladi */
  chevron?: boolean;
  selected?: boolean;
  href?: string;
  /** `href` bilan birga: ilova ichidagi oʻtish uchun (`e.preventDefault()` va router) */
  onClick?: (e: MouseEvent<HTMLElement>) => void;
}

/** Roʻyxat qatori, kamida 58px. `href` yoki `onClick` boʻlsa butun qator bosiladi */
export function Row({ title, sub, icon, value, chevron, selected, href, onClick }: RowProps) {
  const body = (
    <>
      {icon ? <span className="grid min-h-[30px] min-w-[30px] flex-none place-items-center text-ds-brand-ink">{icon}</span> : null}
      <span className="min-w-0 flex-1">
        <span className="block font-[550] leading-[1.3]">{title}</span>
        {sub ? <span className="block text-ds-sm text-ds-ink2">{sub}</span> : null}
      </span>
      {value !== undefined ? <span className="flex-none whitespace-nowrap text-right font-[650]">{value}</span> : null}
      {chevron ? <Chevron /> : null}
    </>
  );
  const inner = "flex min-h-ds-row w-full items-center gap-3 px-4 py-2.5 text-left";
  return (
    <li
      className={cx(
        "relative before:absolute before:right-0 before:top-0 before:h-px before:bg-ds-line first:before:hidden",
        icon ? "before:left-[58px] has-[[data-grade]]:before:left-4" : "before:left-4",
        selected && "bg-ds-soft",
      )}
    >
      {href !== undefined ? (
        <a href={href} onClick={onClick} className={cx(inner, FOCUS)}>
          {body}
        </a>
      ) : onClick ? (
        <button type="button" onClick={onClick} className={cx(inner, FOCUS)}>
          {body}
        </button>
      ) : (
        <div className={inner}>{body}</div>
      )}
    </li>
  );
}
