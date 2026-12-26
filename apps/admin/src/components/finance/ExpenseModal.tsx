import {
  currentMonth,
  expenseDayIn,
  AI_PROVIDERS,
  AI_PROVIDER_LABELS,
  EXPENSE_CATEGORIES,
  EXPENSE_LABELS,
  expenseInput,
  type ExpenseInput,
  type ExpenseRow,
} from "@onatili/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { errMsg } from "../../lib/api";
import { financeApi } from "../../lib/finance-api";
import { useToast } from "../../lib/toast";
import { Field, Modal } from "../ui";

const today = () => new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10);

/** Chiqim qo'shish yoki tahrirlash. AI to'ldirish — dollarda, qaysi provayderga */
export function ExpenseModal({ row, onClose }: { row?: ExpenseRow; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [f, setF] = useState<ExpenseInput>(
    row
      ? {
          repeats: row.repeats,
          date: row.repeats && !row.until ? expenseDayIn({ date: row.since }, currentMonth()) : row.repeats ? row.since : row.date,
          category: row.category,
          amount: row.amount,
          currency: row.currency,
          provider: row.provider,
          note: row.note,
        }
      : { repeats: false, date: today(), category: "AI", amount: 0, currency: "USD", provider: "openai", note: "" },
  );
  const [amount, setAmount] = useState(row ? String(row.amount) : "");
  const set = (p: Partial<ExpenseInput>) => setF((x) => ({ ...x, ...p }));
  const save = useMutation({
    mutationFn: () => {
      const b = expenseInput.parse({ ...f, amount: Number(amount.replace(/\s/g, "").replace(",", ".")) });
      return row ? financeApi.update(row.id, b) : financeApi.add(b);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["finance"] });
      void qc.invalidateQueries({ queryKey: ["stats"] });
      toast(row ? "Saqlandi" : "Chiqim qoʻshildi");
      onClose();
    },
    onError: (e) => toast(e instanceof Error && "issues" in e ? "Summa va sanani tekshiring" : errMsg(e), "error"),
  });
  return (
    <Modal
      title={row ? "Chiqimni tahrirlash" : "Yangi chiqim"}
      onClose={onClose}
      footer={
        <button type="button" className="btn-primary w-full" disabled={!amount || save.isPending} onClick={() => save.mutate()}>
          Saqlash
        </button>
      }
    >
      <div className="space-y-3">
        <Field label="Turi">
          <select
            className="input"
            value={f.category}
            onChange={(e) => {
              const category = e.target.value as ExpenseInput["category"];
              set({ category, ...(category === "AI" ? { currency: "USD", provider: f.provider ?? "openai", repeats: false } : { currency: "UZS" }) });
            }}
          >
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {EXPENSE_LABELS[c]}
              </option>
            ))}
          </select>
        </Field>
        {f.category === "AI" && (
          <Field label="Qaysi hisob" hint="Toʻldirilgan summa shu hisob qoldigʻiga qoʻshiladi">
            <select className="input" value={f.provider ?? "openai"} onChange={(e) => set({ provider: e.target.value as ExpenseInput["provider"] })}>
              {AI_PROVIDERS.map((p) => (
                <option key={p} value={p}>
                  {AI_PROVIDER_LABELS[p]}
                </option>
              ))}
            </select>
          </Field>
        )}
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <Field label="Summa">
            <input
              className="input"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={f.currency === "USD" ? "10" : "150 000"}
            />
          </Field>
          <Field label="Valyuta">
            <select className="input" value={f.currency} onChange={(e) => set({ currency: e.target.value as "UZS" | "USD" })}>
              <option value="UZS">soʻm</option>
              <option value="USD">$</option>
            </select>
          </Field>
        </div>
        <Field label="Sana">
          <input className="input" type="date" value={f.date} onChange={(e) => set({ date: e.target.value })} />
        </Field>
        {f.category !== "AI" && (
          <label className="flex min-h-11 items-center gap-2.5 text-sm font-semibold">
            <input type="checkbox" className="size-5" checked={f.repeats} onChange={(e) => set({ repeats: e.target.checked })} />
            <span>
              Har oy takrorlanadi
              {row?.repeats && <span className="block text-xs font-normal text-ink-3">Oʻzgarish shu oydan boshlanadi, oldingi oylar oʻzgarmaydi</span>}
            </span>
          </label>
        )}
        <Field label="Izoh (ixtiyoriy)">
          <input
            className="input"
            value={f.note ?? ""}
            maxLength={300}
            onChange={(e) => set({ note: e.target.value })}
            placeholder="Masalan: dekabr uchun server"
          />
        </Field>
      </div>
    </Modal>
  );
}
