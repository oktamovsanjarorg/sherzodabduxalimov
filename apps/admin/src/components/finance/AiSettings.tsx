import { AI_PROVIDER_LABELS, type AiFinance, type FinanceSettings, type ModelPrice } from "@onatili/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Settings2 } from "lucide-react";
import { useState } from "react";
import { errMsg } from "../../lib/api";
import { financeApi } from "../../lib/finance-api";
import { useToast } from "../../lib/toast";

const num = (s: string) => Number(s.replace(",", "."));
/** Qoldig'i API'dan olinmaydigan hisoblar */
const MANUAL = ["openai", "gemini"] as const;

/** Qoldiq o'zgargan bo'lsagina yangi payt bilan saqlanadi (aks holda eski hisob buzilmasin); bo'shatilsa — o'chadi */
function manualBalances(bal: Record<string, string>, f: AiFinance, now: string): NonNullable<FinanceSettings["balances"]> {
  const out: NonNullable<FinanceSettings["balances"]> = {};
  for (const p of MANUAL) {
    const v = bal[p]?.trim();
    const old = f.settings.balances[p];
    if (!v) {
      if (old) out[p] = null;
    } else if (!old || old.usd !== num(v)) out[p] = { usd: num(v), at: now };
  }
  return out;
}

/** Narxlar, kabinetdagi qoldiq va dollar kursi (yig'ilgan holda: kamdan-kam o'zgaradi) */
export function AiSettings({ f }: { f: AiFinance }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [prices, setPrices] = useState<Record<string, Record<keyof ModelPrice, string>>>(() =>
    Object.fromEntries(Object.entries(f.settings.prices).map(([m, p]) => [m, { input: String(p.input), cached: String(p.cached), output: String(p.output) }])),
  );
  const [bal, setBal] = useState<Record<string, string>>(() => Object.fromEntries(MANUAL.map((p) => [p, f.settings.balances[p]?.usd?.toString() ?? ""])));
  const [rate, setRate] = useState(f.settings.usdRate?.toString() ?? "");
  const save = useMutation({
    mutationFn: () => {
      const now = new Date().toISOString();
      const body: FinanceSettings = {
        prices: Object.fromEntries(Object.entries(prices).map(([m, p]) => [m, { input: num(p.input), cached: num(p.cached), output: num(p.output) }])),
        usdRate: rate.trim() ? num(rate) : null,
        // Qoldiq o'zgargan bo'lsagina yangi payt bilan saqlanadi (aks holda eski hisob buzilmasin)
        balances: manualBalances(bal, f, now),
      };
      return financeApi.settings(body);
    },
    onSuccess: (d) => {
      qc.setQueryData(["finance", "ai"], d);
      void qc.invalidateQueries({ queryKey: ["finance"] });
      toast("Saqlandi");
    },
    onError: (e) => toast(errMsg(e), "error"),
  });

  if (!open)
    return (
      <button type="button" className="btn-secondary" onClick={() => setOpen(true)}>
        <Settings2 size={16} /> Qoldiq, narxlar va kurs
      </button>
    );
  return (
    <section className="card space-y-5 p-4 sm:p-5">
      <div>
        <h2 className="font-bold">Kabinetdagi qoldiq</h2>
        <p className="mb-2 text-xs text-ink-3">
          OpenAI (platform.openai.com → Billing) va Gemini (Google Cloud → Billing) qoldiqni API orqali bermaydi. Kabinetda ko'rgan summani bir marta kiriting:
          keyingi to'ldirishlar («Chiqimlar»da AI) qo'shiladi, sarf ayriladi.
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          {MANUAL.map((p) => (
            <label key={p} className="text-sm">
              <span className="mb-1 block text-xs font-semibold text-ink-3">{AI_PROVIDER_LABELS[p]}, $</span>
              <input
                className="input"
                inputMode="decimal"
                value={bal[p] ?? ""}
                onChange={(e) => setBal({ ...bal, [p]: e.target.value })}
                placeholder="masalan 12.40"
              />
            </label>
          ))}
        </div>
      </div>
      <div>
        <h2 className="font-bold">Narxlar ($ / 1 mln token)</h2>
        <p className="mb-2 text-xs text-ink-3">
          Provayder narxni o'zgartirsa, shu yerda yangilang. Gemini 3.8 Flash narxi 2027-yil 1-yanvardan ikki baravar oshadi.
        </p>
        <div className="space-y-2">
          {Object.entries(prices).map(([m, p]) => (
            <div key={m} className="grid grid-cols-[minmax(0,1fr)_repeat(3,72px)] items-end gap-2 text-sm">
              <span className="truncate pb-2 font-semibold">{m}</span>
              {(["input", "cached", "output"] as const).map((k) => (
                <label key={k}>
                  <span className="block text-[11px] text-ink-3">{k === "input" ? "kirish" : k === "cached" ? "kesh" : "chiqish"}</span>
                  <input
                    className="input px-2"
                    inputMode="decimal"
                    value={p[k]}
                    onChange={(e) => setPrices({ ...prices, [m]: { ...p, [k]: e.target.value } })}
                  />
                </label>
              ))}
            </div>
          ))}
        </div>
      </div>
      <label className="block max-w-xs text-sm">
        <span className="mb-1 block font-bold">Dollar kursi</span>
        <input className="input" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="bo'sh: Markaziy bank kursi" />
      </label>
      <div className="flex gap-2">
        <button type="button" className="btn-primary" disabled={save.isPending} onClick={() => save.mutate()}>
          Saqlash
        </button>
        <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>
          Yopish
        </button>
      </div>
    </section>
  );
}
