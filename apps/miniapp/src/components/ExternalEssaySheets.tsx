import type { MyExternalResultDetail } from "@onatili/shared";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../lib/api";

/** Offline test essesi: o'quvchining o'z varoqlari (rasm) va ustoz tekshirgan matn */
export function ExternalEssaySheets({ r }: { r: MyExternalResultDetail }) {
  const [showText, setShowText] = useState(false);
  if (!r.essayPages && !r.essayText) return null;
  return (
    <div className="mt-4">
      {r.essayPages > 0 && (
        <>
          <p className="mb-2 text-sm font-bold">Esse varoqlari</p>
          <div className="space-y-2">
            {Array.from({ length: r.essayPages }, (_, n) => (
              <Sheet key={n} id={r.id} n={n} />
            ))}
          </div>
        </>
      )}
      {r.essayText && (
        <div className="mt-3">
          <button onClick={() => setShowText((v) => !v)} className="text-sm font-bold text-brand">
            {showText ? "Esse matnini yopish" : "Esse matnini ko'rish"}
          </button>
          {showText && <p className="mt-2 whitespace-pre-wrap rounded-xl bg-hint/10 px-3 py-2 text-sm leading-relaxed">{r.essayText}</p>}
        </div>
      )}
    </div>
  );
}

function Sheet({ id, n }: { id: string; n: number }) {
  const img = useQuery({ queryKey: ["external-essay-page", id, n], queryFn: () => api.myExternalEssayPage(id, n), staleTime: Infinity });
  const [full, setFull] = useState(false);
  if (img.isError) return <p className="rounded-xl bg-hint/10 px-3 py-2 text-xs text-hint">{n + 1}-varoqni yuklab bo'lmadi</p>;
  if (!img.data) return <div className="skeleton aspect-[3/4] w-full" />;
  const page = <img src={img.data} alt={`${n + 1}-varoq`} className="block w-full" />;
  return (
    <>
      <button onClick={() => setFull(true)} className="block w-full overflow-hidden rounded-xl bg-section text-left">
        {page}
        <span className="block px-3 py-1.5 text-xs text-hint">{n + 1}-varoq · kattalashtirish uchun bosing</span>
      </button>
      {full && (
        <div className="fixed inset-0 z-50 overflow-auto bg-black/90" onClick={() => setFull(false)}>
          <div className="mx-auto w-[200%] max-w-none sm:w-full sm:max-w-3xl">{page}</div>
        </div>
      )}
    </>
  );
}
