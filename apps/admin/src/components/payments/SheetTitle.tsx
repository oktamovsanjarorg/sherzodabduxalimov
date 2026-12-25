import type { ReactNode } from "react";

/** Pastki oyna sarlavhasi: ism yoki savol (serif) va ostida bir qator izoh */
export function SheetTitle({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <>
      <span className="block break-words font-ds-serif text-[24px] font-semibold leading-tight">{children}</span>
      {sub && <span className="mt-1 block text-ds-sm font-normal text-ds-ink2">{sub}</span>}
    </>
  );
}
