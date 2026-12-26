import { cx } from "@onatili/ui";
import { ChevronDown } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { FOCUS } from "./PanelUi";

const TOP = 3;

/**
 * Oʻsib ketadigan roʻyxat: birinchi uchtasi koʻrinadi, qolgani «Yana 14 ta» qatori bosilganda shu joyning oʻzida ochiladi. Uzun roʻyxat
 * pastdagi diagrammalarni surib yubormasin (Sanjar, 2026-12-26). Uchta va undan kam boʻlsa qator chiqmaydi. Karta `flush` boʻlsin
 */
export function ShortList<T>({ items, className, children }: { items: readonly T[]; className?: string; children: (item: T) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const toggle = () => {
    setOpen(!open);
    // Yigʻilganda sahifa qisqaradi: bosilgan qator koʻz oldidan ketib qolmasin
    if (open) requestAnimationFrame(() => button.current?.scrollIntoView({ block: "nearest" }));
  };
  return (
    <>
      <ul className={className}>{(open ? items : items.slice(0, TOP)).map(children)}</ul>
      {items.length > TOP && (
        <button
          ref={button}
          type="button"
          aria-expanded={open}
          onClick={toggle}
          className={cx(
            "flex min-h-[48px] w-full scroll-my-32 items-center justify-between gap-3 border-t border-ds-line px-4 font-semibold text-ds-brand-ink",
            FOCUS,
          )}
        >
          {open ? "Yigʻish" : `Yana ${items.length - TOP} ta`}
          <ChevronDown size={18} aria-hidden="true" className={cx("flex-none", open && "rotate-180")} />
        </button>
      )}
    </>
  );
}
