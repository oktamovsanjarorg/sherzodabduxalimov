import type { MyExternalResultDetail } from "@onatili/shared";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../lib/api";
import { PageViewer } from "./PageViewer";

/** Offline test essesi: o'quvchining o'z varaqlari (rasm) va ustoz tekshirgan matn */
export function ExternalEssaySheets({ r }: { r: MyExternalResultDetail }) {
  const [showText, setShowText] = useState(false);
  if (!r.essayPages && !r.essayText) return null;
  return (
    <div className="mt-4">
      {r.essayPages > 0 && (
        <>
          <p className="mb-2 text-ds-sm font-[650]">Esse varaqlari</p>
          <div className="space-y-2">
            {Array.from({ length: r.essayPages }, (_, n) => (
              <Sheet key={n} id={r.id} n={n} />
            ))}
          </div>
        </>
      )}
      {r.essayText && (
        <div className="mt-3">
          <button onClick={() => setShowText((v) => !v)} className="text-ds-sm font-semibold text-ds-brand-ink">
            {showText ? "Esse matnini yopish" : "Esse matnini koʻrish"}
          </button>
          {showText && <p className="mt-2 whitespace-pre-wrap rounded-xl bg-ds-soft px-3 py-2 text-ds-sm leading-relaxed">{r.essayText}</p>}
        </div>
      )}
    </div>
  );
}

function Sheet({ id, n }: { id: string; n: number }) {
  const img = useQuery({ queryKey: ["external-essay-page", id, n], queryFn: () => api.myExternalEssayPage(id, n), staleTime: Infinity });
  const [full, setFull] = useState(false);
  const orig = useQuery({
    queryKey: ["external-essay-page-full", id, n],
    queryFn: () => api.myExternalEssayPage(id, n, true),
    staleTime: Infinity,
    gcTime: 60_000,
    enabled: full,
  });
  if (img.isError) return <p className="rounded-xl bg-ds-soft px-3 py-2 text-ds-xs text-ds-ink2">{n + 1}-varaqni yuklab boʻlmadi</p>;
  if (!img.data) return <div className="skeleton aspect-[3/4] w-full" />;
  const sheet = (src: string) => <img src={src} alt={`${n + 1}-varaq`} className="block w-full" />;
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
