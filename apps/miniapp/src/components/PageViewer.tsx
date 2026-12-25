import { Minus, Plus, X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useBackButton } from "../lib/hooks";
import { holdVerticalSwipes } from "../lib/telegram";
import { usePanZoom } from "../lib/usePanZoom";

const BTN = "tap flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white";

/** Varaq to'liq ekranda: ikki barmoq, ikki marta bosish yoki tugmalar bilan kattalashtiriladi, barmoq bilan suriladi */
export function PageViewer({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const view = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const { percent, zoomBy } = usePanZoom(view, content);
  useBackButton(onClose);
  // Pastga surish Mini App'ni yopib qo'ymasin
  useEffect(() => {
    const release = holdVerticalSwipes();
    return release;
  }, []);

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-50 flex flex-col bg-black pt-safe-top font-ds">
      <div ref={view} className="relative min-h-0 flex-1 touch-none select-none overflow-hidden">
        <div ref={content} className="absolute left-0 top-0 w-full max-w-3xl origin-top-left [&_img]:pointer-events-none">
          {children}
        </div>
      </div>
      <div
        className="flex items-center gap-2 px-4 pt-3"
        style={{ paddingBottom: "max(12px, var(--tg-safe-area-inset-bottom, 0px), env(safe-area-inset-bottom, 0px))" }}
      >
        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-white/80">{title}</span>
        <button type="button" className={BTN} onClick={() => zoomBy(1 / 1.5)} aria-label="Kichraytirish">
          <Minus size={20} />
        </button>
        <span className="w-12 text-center text-xs font-bold text-white/80">{percent}%</span>
        <button type="button" className={BTN} onClick={() => zoomBy(1.5)} aria-label="Kattalashtirish">
          <Plus size={20} />
        </button>
        <button type="button" className={BTN} onClick={onClose} aria-label="Yopish">
          <X size={20} />
        </button>
      </div>
    </div>,
    document.body,
  );
}
