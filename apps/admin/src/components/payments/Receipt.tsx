import { cx } from "@onatili/ui";
import { useQuery } from "@tanstack/react-query";
import { ImageOff, Maximize2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import { receiptApi } from "../../lib/receipt-api";
import { Spinner } from "../ui";

// blob: URL keshda qoladi (qayta ochilganda qayta yuklanmaydi). Rasm kichik, xotira muammo emas.
const useReceiptImage = (id: string, bot: boolean, n = 0) =>
  useQuery({ queryKey: ["receipt", id, n], queryFn: () => (bot ? receiptApi.image(id, n) : api.receipt(id)), staleTime: Infinity, gcTime: 10 * 60_000 });

/** Albomning keyingi rasmi: faqat chek ochilganda yuklanadi */
function MorePhoto({ id, n }: { id: string; n: number }) {
  const img = useReceiptImage(id, true, n);
  if (img.data) return <img src={img.data} alt={`Toʻlov cheki, ${n + 1}-rasm`} className="max-w-full" />;
  return <div className="grid h-40 place-items-center text-ds-sm text-white">{img.isPending ? <Spinner /> : `${n + 1}-rasm yuklanmadi`}</div>;
}

/** Chek toʻliq ekranda, albom boʻlsa rasmlari ostma-ost. Bosish yoki Esc yopadi */
function ReceiptFull({ id, src, photos, onClose }: { id: string; src: string; photos: number; onClose: () => void }) {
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
      {photos > 1 ? (
        <div className="m-auto flex max-h-full flex-col items-center gap-3 overflow-y-auto overscroll-contain">
          <img src={src} alt="Toʻlov cheki, 1-rasm" className="max-w-full" />
          {Array.from({ length: photos - 1 }, (_, i) => (
            <MorePhoto key={i} id={id} n={i + 1} />
          ))}
        </div>
      ) : (
        <img src={src} alt="Toʻlov cheki" className="m-auto max-h-full max-w-full object-contain" />
      )}
    </div>
  );
}

/** Chek rasmi: summa va sanasi ochmasdan oʻqiladi, bosilsa toʻliq ochiladi. Oʻlchami `className` bilan. `bot`: botga yuborilgani, `photos`: albomdagi rasmlar soni */
export function Receipt({ id, className, bot = false, photos = 1 }: { id: string; className: string; bot?: boolean; photos?: number }) {
  const [open, setOpen] = useState(false);
  const img = useReceiptImage(id, bot);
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
        {photos > 1 && (
          <span className="absolute left-1.5 top-1.5 rounded-lg bg-black/65 px-2 py-0.5 text-ds-xs font-semibold text-white">{photos} ta rasm</span>
        )}
        <span className="absolute bottom-1.5 right-1.5 grid size-7 place-items-center rounded-lg bg-black/55 text-white">
          <Maximize2 size={14} aria-hidden="true" />
        </span>
      </button>
      {open && <ReceiptFull id={id} src={img.data} photos={photos} onClose={() => setOpen(false)} />}
    </>
  );
}
