import { cx } from "@onatili/ui";
import { useQuery } from "@tanstack/react-query";
import { ImageOff, Maximize2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import { receiptApi } from "../../lib/receipt-api";
import { Spinner } from "../ui";

/** Chek toʻliq ekranda. Bosish yoki Esc yopadi */
function ReceiptFull({ src, onClose }: { src: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Toʻlov cheki"
      className="fixed inset-0 z-50 flex bg-black/85 p-3 pt-[calc(var(--safe-top)+56px)]"
      onClick={onClose}
    >
      <button
        type="button"
        autoFocus
        aria-label="Yopish"
        className="absolute right-3 top-[calc(var(--safe-top)+6px)] grid size-11 place-items-center rounded-full bg-white/15 text-white"
      >
        <X size={22} aria-hidden="true" />
      </button>
      <img src={src} alt="Toʻlov cheki" className="m-auto max-h-full max-w-full object-contain" />
    </div>
  );
}

/** Chek rasmi: summa va sanasi ochmasdan oʻqiladi, bosilsa toʻliq ochiladi. Oʻlchami `className` bilan. `bot`: botga yuborilgani */
export function Receipt({ id, className, bot = false }: { id: string; className: string; bot?: boolean }) {
  const [open, setOpen] = useState(false);
  // blob: URL keshda qoladi (qayta ochilganda qayta yuklanmaydi). Rasm kichik, xotira muammo emas.
  const img = useQuery({ queryKey: ["receipt", id], queryFn: () => (bot ? receiptApi.image(id) : api.receipt(id)), staleTime: Infinity, gcTime: 10 * 60_000 });
  const box = cx("rounded-ds-ctl border border-ds-line bg-ds-mute", className);
  if (!img.data)
    return (
      <div className={cx("grid place-items-center gap-1 p-2 text-center text-ds-xs text-ds-ink2", box)}>
        {img.isPending ? (
          <Spinner />
        ) : (
          <span>
            <ImageOff size={18} className="mx-auto mb-1" aria-hidden="true" />
            Chek yuklanmadi
          </span>
        )}
      </div>
    );
  return (
    <>
      <button type="button" aria-label="Chekni kattalashtirish" onClick={() => setOpen(true)} className={cx("relative overflow-hidden", box)}>
        <img src={img.data} alt="Toʻlov cheki" className="size-full object-cover object-[50%_20%]" />
        <span className="absolute bottom-1.5 right-1.5 grid size-7 place-items-center rounded-lg bg-black/55 text-white">
          <Maximize2 size={14} aria-hidden="true" />
        </span>
      </button>
      {open && <ReceiptFull src={img.data} onClose={() => setOpen(false)} />}
    </>
  );
}
