import { useEffect, useId, type ReactNode } from "react";
import { SurfaceContext } from "./surface";

/**
 * Pastdan chiqadigan oyna: qisqa amal uchun (kompyuterda oʻrtada). Esc yoki tashqariga bosish yopadi.
 * Ochiq turganda orqadagi sahifa surilmaydi.
 */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode }) {
  const titleId = useId();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-end bg-[rgb(14_28_22/0.45)] font-ds text-ds-base text-ds-ink lg:items-center lg:justify-center"
      onClick={onClose}
    >
      <SurfaceContext.Provider value="paper">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          onClick={(e) => e.stopPropagation()}
          className="flex max-h-[88%] flex-col gap-3 overflow-y-auto overscroll-contain rounded-t-ds-sheet bg-ds-paper px-4 pb-[max(18px,env(safe-area-inset-bottom))] pt-2 lg:w-[440px] lg:rounded-ds-sheet lg:pt-4"
        >
          <span aria-hidden="true" className="mb-1 h-1 w-10 flex-none self-center rounded-sm bg-ds-line lg:hidden" />
          <h2 id={titleId} className="text-ds-h2 font-[650]">
            {title}
          </h2>
          {children}
        </div>
      </SurfaceContext.Provider>
    </div>
  );
}
