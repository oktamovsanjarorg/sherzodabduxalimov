import { monthLabel } from "@onatili/shared";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AiPanel } from "../components/finance/AiPanel";
import { ExpenseList } from "../components/finance/ExpenseList";
import { FinanceOverview } from "../components/finance/FinanceOverview";
import { PageHeader, Segmented } from "../components/ui";

const thisMonth = () => new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 7);
const shift = (m: string, k: number) => {
  const [y, mo] = m.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1 + k, 1)).toISOString().slice(0, 7);
};
type Tab = "main" | "out" | "ai";

/** Hisob-kitob (faqat ega): umumiy (kirim/chiqim/foyda), chiqimlar ro'yxati, AI hisoblari */
export function FinancePage() {
  const [month, setMonth] = useState(thisMonth());
  const [params, setParams] = useSearchParams();
  const raw = params.get("tab");
  const tab: Tab = raw === "out" || raw === "ai" ? raw : "main";
  return (
    <>
      <PageHeader
        title="Hisob-kitob"
        subtitle="Chiqimlar nazorati: nimaga qancha ketyapti, AI hisobida qancha pul qoldi."
        actions={
          tab !== "ai" && (
            <div className="flex items-center gap-1 rounded-xl border border-line bg-surface p-1">
              <button className="btn-ghost btn-sm" aria-label="Oldingi oy" onClick={() => setMonth(shift(month, -1))}>
                <ChevronLeft size={16} />
              </button>
              <span className="min-w-[120px] text-center text-sm font-bold capitalize">{monthLabel(month)}</span>
              <button className="btn-ghost btn-sm" aria-label="Keyingi oy" disabled={month >= thisMonth()} onClick={() => setMonth(shift(month, 1))}>
                <ChevronRight size={16} />
              </button>
            </div>
          )
        }
      />
      <Segmented
        className="mb-5"
        value={tab}
        onChange={(k) => setParams(k === "main" ? {} : { tab: k }, { replace: true })}
        options={
          [
            ["main", "Umumiy"],
            ["out", "Chiqimlar"],
            ["ai", "🤖 AI hisoblari"],
          ] as const
        }
      />
      {tab === "main" && <FinanceOverview month={month} onAi={() => setParams({ tab: "ai" }, { replace: true })} />}
      {tab === "out" && <ExpenseList month={month} />}
      {tab === "ai" && <AiPanel />}
    </>
  );
}
