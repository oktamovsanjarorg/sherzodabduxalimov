import type { PageAnnotations } from "@onatili/shared";
import { useQuery } from "@tanstack/react-query";
import { Maximize2, X } from "lucide-react";
import { useState } from "react";
import { api } from "../lib/api";
import { PageOverlay } from "./Marked";
import { PageViewer } from "./PageViewer";

const usePage = (id: string, n: number) => useQuery({ queryKey: ["essay-page", id, n], queryFn: () => api.essayPage(id, n), staleTime: Infinity });
/** Kattalashtirilganda asl rasm (yuklanguncha kichigi ko'rinadi) */
const useOriginal = (id: string, n: number, on: boolean) =>
  useQuery({ queryKey: ["essay-page-full", id, n], queryFn: () => api.essayPage(id, n, true), staleTime: Infinity, gcTime: 60_000, enabled: on });

/** Xatolari belgilangan varaq: bosilsa to'liq ekranda kattalashtirib ko'rish */
export function AnnotatedPage({ id, n, a }: { id: string; n: number; a: PageAnnotations }) {
  const img = usePage(id, n);
  const [ratio, setRatio] = useState(1.4);
  const [full, setFull] = useState(false);
  const orig = useOriginal(id, n, full);
  if (!img.data) return <div className="skeleton aspect-[3/4] w-full" />;
  const sheet = (src: string) => (
    <div className="relative w-full">
      <img
        src={src}
        alt={`${n + 1}-varaq`}
        className="block w-full"
        onLoad={(ev) => setRatio(ev.currentTarget.naturalHeight / ev.currentTarget.naturalWidth || 1.4)}
      />
      <PageOverlay a={a} ratio={ratio} />
    </div>
  );
  return (
    <>
      <button onClick={() => setFull(true)} className="block w-full overflow-hidden rounded-xl bg-ds-soft text-left">
        {sheet(img.data)}
        <span className="block px-3 py-1.5 text-ds-xs text-ds-ink2">{n + 1}-varaq · kattalashtirish uchun bosing</span>
      </button>
      {full && (
        <PageViewer title={`${n + 1}-varaq`} onClose={() => setFull(false)}>
          {sheet(orig.data ?? img.data)}
        </PageViewer>
      )}
    </>
  );
}

/** Kichik varaq rasmi: bosilsa to'liq ekranda. onRemove — qoralamada o'chirish tugmasi */
export function PageThumb({ id, n, onRemove }: { id: string; n: number; onRemove?: () => void }) {
  const img = usePage(id, n);
  const [full, setFull] = useState(false);
  const orig = useOriginal(id, n, full);
  const alt = `${n + 1}-varaq`;
  return (
    <div className="relative aspect-[3/4] overflow-hidden rounded-xl bg-ds-soft">
      {img.data ? (
        <button type="button" onClick={() => setFull(true)} className="block h-full w-full" aria-label={`${alt}: kattalashtirish`}>
          <img src={img.data} alt={alt} className="h-full w-full object-contain" />
          <span className="absolute bottom-2 right-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white">
            <Maximize2 size={15} />
          </span>
        </button>
      ) : (
        <div className="skeleton h-full w-full" />
      )}
      <span className="pointer-events-none absolute left-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-bold text-white">{n + 1}</span>
      {onRemove && (
        <button
          onClick={onRemove}
          className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white"
          aria-label="Oʻchirish"
        >
          <X size={16} />
        </button>
      )}
      {full && img.data && (
        <PageViewer title={alt} onClose={() => setFull(false)}>
          <img src={orig.data ?? img.data} alt={alt} className="block w-full" />
        </PageViewer>
      )}
    </div>
  );
}
