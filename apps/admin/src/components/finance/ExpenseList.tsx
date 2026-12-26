import { AI_PROVIDER_LABELS, EXPENSE_LABELS, formatSum, type ExpenseRow } from "@onatili/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Receipt, Trash2 } from "lucide-react";
import { useState } from "react";
import { errMsg } from "../../lib/api";
import { financeApi } from "../../lib/finance-api";
import { useToast } from "../../lib/toast";
import { ConfirmButton, Empty, Spinner } from "../ui";
import { ExpenseModal } from "./ExpenseModal";

const ddmm = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}`;

/** Oy chiqimlari: ro'yxat, qo'shish, tahrirlash, o'chirish */
export function ExpenseList({ month }: { month: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [edit, setEdit] = useState<ExpenseRow | "new" | null>(null);
  const q = useQuery({ queryKey: ["finance", "expenses", month], queryFn: () => financeApi.expenses(month) });
  const drop = useMutation({
    mutationFn: financeApi.drop,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["finance"] });
      void qc.invalidateQueries({ queryKey: ["stats"] });
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  const rows = q.data ?? [];
  const total = rows.reduce((t, r) => t + r.amountUzs, 0);
  return (
    <div className="space-y-4">
      {edit && <ExpenseModal row={edit === "new" ? undefined : edit} onClose={() => setEdit(null)} />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-2">
          Jami: <b className="text-ink">{formatSum(total)} soʻm</b>
        </p>
        <button type="button" className="btn-primary" onClick={() => setEdit("new")}>
          <Plus size={17} /> Chiqim qoʻshish
        </button>
      </div>
      {q.isPending ? (
        <Spinner className="text-ink-4" />
      ) : q.isError ? (
        <p className="text-sm text-red-600">{errMsg(q.error)}</p>
      ) : !rows.length ? (
        <Empty Icon={Receipt} title="Bu oy chiqim yoʻq" hint="AI hisobini toʻldirish, server, reklama, maosh — hammasini shu yerga yozing" />
      ) : (
        <ul className="card divide-y divide-line">
          {rows.map((r) => (
            <li key={`${r.id}-${r.date}`} className="flex items-center gap-3 px-4 py-3">
              <span className="w-12 shrink-0 text-sm tabular-nums text-ink-3">{ddmm(r.date)}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">
                  {EXPENSE_LABELS[r.category]}
                  {r.provider && <span className="font-normal text-ink-3"> · {AI_PROVIDER_LABELS[r.provider]}</span>}
                </p>
                {(r.repeats || r.note || r.author) && (
                  <p className="truncate text-xs text-ink-3">{[r.repeats && "har oy", r.note, r.author].filter(Boolean).join(" · ")}</p>
                )}
              </div>
              <div className="shrink-0 text-right">
                <p className="text-sm font-bold tabular-nums">{r.currency === "USD" ? `$${r.amount}` : `${formatSum(r.amount)} soʻm`}</p>
                {r.currency === "USD" && <p className="text-[11px] text-ink-4">≈ {formatSum(r.amountUzs)} soʻm</p>}
              </div>
              <button type="button" className="btn-ghost btn-sm" aria-label="Tahrirlash" onClick={() => setEdit(r)}>
                <Pencil size={15} />
              </button>
              <ConfirmButton
                label={r.repeats ? "Hamma oydan oʻchsinmi?" : undefined}
                onConfirm={() => drop.mutate(r.id)}
                className="btn-ghost btn-sm text-red-600"
              >
                <Trash2 size={15} />
              </ConfirmButton>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
