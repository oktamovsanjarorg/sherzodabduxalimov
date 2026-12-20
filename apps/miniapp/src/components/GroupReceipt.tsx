import { formatSum, type MyPayment } from "@onatili/shared";
import { compressImage } from "@onatili/ui/image";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Clock, ImagePlus, Loader2 } from "lucide-react";
import { useRef, useState } from "react";
import { api, ApiError } from "../lib/api";
import { formatDate } from "../lib/hooks";
import { confirmDialog, hapticResult } from "../lib/telegram";

/** F-02: guruh o'quvchisi oylik to'lov chekini yuboradi; xodim tasdiqlaydi. Yuborilgan bo'lsa — "tekshirilmoqda" */
export function GroupReceipt({ amountUzs, pending }: { amountUzs: number; pending: MyPayment | null }) {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState<string | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["billing"] });
  const send = useMutation({
    mutationFn: async (f: File) => api.submitPayment({ group: "1" }, await compressImage(f), ""),
    onSuccess: () => {
      hapticResult("success");
      refresh();
    },
    onError: (e) => setErr(e instanceof ApiError ? e.message : (e as Error).message || "Yuborib boʻlmadi, internetni tekshiring"),
  });
  const cancel = useMutation({ mutationFn: (id: string) => api.cancelPayment(id), onSuccess: refresh });

  if (pending)
    return (
      <div className="card mt-4 text-center">
        <Clock size={32} className="mx-auto text-brand" />
        <p className="mt-2 font-bold">Chekingiz tekshirilmoqda</p>
        <p className="mt-1 text-sm text-hint">
          {formatSum(pending.amountUzs)} soʻm · {formatDate(pending.createdAt)}. Tasdiqlangach bot orqali xabar keladi.
        </p>
        <button
          className="mt-3 text-sm font-semibold text-danger disabled:opacity-50"
          disabled={cancel.isPending}
          onClick={async () => {
            if (await confirmDialog("Yuborilgan chekni bekor qilasizmi?")) cancel.mutate(pending.id);
          }}
        >
          Notoʻgʻri rasm yubordim — bekor qilish
        </button>
      </div>
    );

  return (
    <>
      <p className="mb-2 mt-6 px-1 text-sm font-bold text-hint">Chekni yuborish</p>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        aria-label="Toʻlov cheki rasmi"
        className="sr-only"
        onChange={(e) => {
          setErr(null);
          const f = e.target.files?.[0];
          if (f && !send.isPending) send.mutate(f);
          e.target.value = "";
        }}
      />
      <button
        onClick={() => fileRef.current?.click()}
        disabled={send.isPending}
        className="card tap flex w-full flex-col items-center gap-2 border-2 border-dashed border-hint/30 py-6 text-hint disabled:opacity-60"
      >
        {send.isPending ? <Loader2 size={28} className="animate-spin" /> : <ImagePlus size={28} />}
        <span className="text-sm font-semibold">{send.isPending ? "Yuborilmoqda…" : `${formatSum(amountUzs)} soʻmlik chek rasmini tanlang`}</span>
      </button>
      {err && <p className="mt-2 px-1 text-sm text-danger">{err}</p>}
      <p className="mt-2 px-1 text-center text-xs text-hint">Ustoz tekshirgach oylik toʻlovingiz belgilanadi. Naqd toʻlasangiz — avvalgidek darsda.</p>
    </>
  );
}
