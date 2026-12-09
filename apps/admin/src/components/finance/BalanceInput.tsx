import type { AiProvider } from "@onatili/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { useState } from "react";
import { errMsg } from "../../lib/api";
import { financeApi } from "../../lib/finance-api";
import { useToast } from "../../lib/toast";

/** Qoldiqni API orqali bermaydigan hisoblar: kabinetdagi summani ko'rish joyi */
const BILLING: Partial<Record<AiProvider, string>> = {
  openai: "https://platform.openai.com/settings/organization/billing/overview",
  gemini: "https://console.cloud.google.com/billing",
};

/**
 * Kartaning o'zida: kabinetdagi qoldiqni kiritish. Keyin to'ldirishlar («Chiqimlar» → AI) qo'shiladi, sarf ayriladi.
 * empty: qoldiq hali kiritilmagan — ochiq turadi; aks holda «Yangilash» bosilganda ochiladi
 */
export function BalanceInput({ provider, empty }: { provider: AiProvider; empty: boolean }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [open, setOpen] = useState(empty);
  const [v, setV] = useState("");
  const save = useMutation({
    mutationFn: () => financeApi.settings({ balances: { [provider]: { usd: Number(v.replace(",", ".")), at: new Date().toISOString() } } }),
    onSuccess: (d) => {
      qc.setQueryData(["finance", "ai"], d);
      setV("");
      setOpen(false);
      toast("Qoldiq saqlandi");
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  const ok = v.trim() !== "" && Number.isFinite(Number(v.replace(",", "."))) && Number(v.replace(",", ".")) >= 0;
  if (!open)
    return (
      <button type="button" className="mt-1 text-xs font-semibold text-brand-fg hover:underline" onClick={() => setOpen(true)}>
        Qoldiqni yangilash
      </button>
    );
  return (
    <div className="mt-2 rounded-xl bg-surface-2 p-3">
      <p className="text-xs text-ink-2">
        Kabinetdagi qoldiqni kiriting{" "}
        {BILLING[provider] && (
          <a href={BILLING[provider]} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 font-semibold text-brand-fg underline">
            kabinetni ochish <ExternalLink size={11} />
          </a>
        )}
      </p>
      <form
        className="mt-2 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (ok) save.mutate();
        }}
      >
        <input className="input h-10 min-w-0 flex-1" inputMode="decimal" placeholder="$ masalan 12.40" value={v} onChange={(e) => setV(e.target.value)} />
        <button type="submit" className="btn-primary btn-sm h-10" disabled={!ok || save.isPending}>
          Saqlash
        </button>
      </form>
    </div>
  );
}
