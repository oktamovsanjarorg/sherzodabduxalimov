import { EXPENSE_GROUP_LABELS, expenseGroup, type ExpenseRow, formatDay, formatMoney, tashkentToday } from "@onatili/shared";
import { Button, List, Note, Row, Sheet, Skeleton } from "@onatili/ui";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { errMsg } from "../../lib/api";
import { financeApi } from "../../lib/finance-api";
import { R } from "../../lib/routes";
import { ExpenseForm } from "./ExpenseForm";

/** Statistikadagi xarajatlar: davr roʻyxati va qoʻshish. Roʻyxat boʻsh boʻlsa darrov yozish oynasi ochiladi */
export function ExpensesSheet({ query, onClose }: { query: string; onClose: () => void }) {
  const [form, setForm] = useState<ExpenseRow | "new" | null>(null);
  const q = useQuery({
    queryKey: ["finance", "expenses", query],
    queryFn: async () => {
      const [rows, later] = await Promise.all([financeApi.expensesIn(query), financeApi.upcoming()]);
      // Har oylik xarajat davrda bir necha kun chiqadi, roʻyxatda bitta qator
      return [...new Map([...later, ...rows].map((r) => [r.id, r])).values()];
    },
  });
  const empty = q.data?.length === 0;
  if (form || empty) return <ExpenseForm row={form === "new" || !form ? undefined : form} onClose={empty ? onClose : () => setForm(null)} />;
  return (
    <Sheet open onClose={onClose} title="Xarajatlar">
      {q.isError ? (
        <Note tone="bad">{errMsg(q.error)}</Note>
      ) : q.isPending ? (
        <Skeleton className="h-48 w-full" />
      ) : (
        <div className="-mx-4">
          <List>
            {q.data.map((r) => (
              <ExpenseLine key={r.id} r={r} onEdit={() => setForm(r)} />
            ))}
          </List>
        </div>
      )}
      <Button full onClick={() => setForm("new")}>
        Xarajat qoʻshish
      </Button>
    </Sheet>
  );
}

function ExpenseLine({ r, onEdit }: { r: ExpenseRow; onEdit: () => void }) {
  const navigate = useNavigate();
  const today = tashkentToday();
  const when = !r.repeats
    ? formatDay(r.date, { today })
    : r.until
      ? `${formatDay(r.until, { today })}gacha har oy`
      : `Har oy ${Number(r.since.slice(8))}-kuni${r.since > today ? `, ${formatDay(r.since, { today })}dan` : ""}`;
  return (
    <Row
      chevron
      title={EXPENSE_GROUP_LABELS[expenseGroup(r.category)]}
      sub={[when, r.note].filter(Boolean).join(", ")}
      value={formatMoney(r.amountUzs)}
      // Dollardagi va AI hisobi toʻldirishlari Hisob-kitobda tahrirlanadi: u yerda valyuta va hisob ham bor
      onClick={r.currency === "USD" || r.category === "AI" ? () => navigate(`${R.finance}?tab=out`) : onEdit}
    />
  );
}
