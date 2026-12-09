import { type AiFinance, type FinanceSettings, type ModelPrice } from "@onatili/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Settings2 } from "lucide-react";
import { useState } from "react";
import { errMsg } from "../../lib/api";
import { financeApi } from "../../lib/finance-api";
import { useToast } from "../../lib/toast";

const num = (s: string) => Number(s.replace(",", "."));
/** Narxlar va dollar kursi (yig'ilgan holda: kamdan-kam o'zgaradi) */
export function AiSettings({ f }: { f: AiFinance }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [prices, setPrices] = useState<Record<string, Record<keyof ModelPrice, string>>>(() =>
    Object.fromEntries(Object.entries(f.settings.prices).map(([m, p]) => [m, { input: String(p.input), cached: String(p.cached), output: String(p.output) }])),
  );
  const [rate, setRate] = useState(f.settings.usdRate?.toString() ?? "");
  const save = useMutation({
    mutationFn: () => {
      const body: FinanceSettings = {
        prices: Object.fromEntries(Object.entries(prices).map(([m, p]) => [m, { input: num(p.input), cached: num(p.cached), output: num(p.output) }])),
        usdRate: rate.trim() ? num(rate) : null,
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
        <Settings2 size={16} /> Narxlar va dollar kursi
      </button>
    );
  return (
    <section className="card space-y-5 p-4 sm:p-5">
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
