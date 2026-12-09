import { EXPENSE_CATEGORIES, EXPENSE_LABELS, formatSum, monthLabel, type FinanceMonth } from "@onatili/shared";
import { useQuery } from "@tanstack/react-query";
import { ArrowDownLeft, ArrowUpRight, Bot, type LucideIcon } from "lucide-react";
import { errMsg } from "../../lib/api";
import { financeApi, SERIES } from "../../lib/finance-api";
import { Spinner } from "../ui";

const sum = (n: number) => `${formatSum(n)} so'm`;

function Kpi({ Icon, label, value, hint, tone }: { Icon: LucideIcon; label: string; value: string; hint: string; tone?: "bad" | "good" }) {
  return (
    <div className="card h-full p-4">
      <p className="flex items-center gap-1.5 text-xs font-bold text-ink-3">
        <Icon size={14} /> {label}
      </p>
      <p className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">{value}</p>
      <p
        className={`mt-0.5 text-xs leading-snug ${tone === "bad" ? "font-semibold text-red-700" : tone === "good" ? "font-semibold text-green-700" : "text-ink-3"}`}
      >
        {hint}
      </p>
    </div>
  );
}

/** O'tgan oyga nisbatan o'zgarish */
function change(cur: number, prev: number): { text: string; tone?: "bad" | "good" } {
  if (!prev) return { text: cur ? "O'tgan oy chiqim yo'q edi" : "Bu oy chiqim kiritilmagan" };
  const pct = Math.round(((cur - prev) / prev) * 100);
  if (pct === 0) return { text: "O'tgan oy bilan bir xil" };
  return pct > 0 ? { text: `O'tgan oydan ${pct}% ko'p`, tone: "bad" } : { text: `O'tgan oydan ${-pct}% kam`, tone: "good" };
}

/** 6 oy chiqimi: bitta qator ustunlar (bitta o'q, so'm) */
function Trend({ months }: { months: FinanceMonth[] }) {
  const max = Math.max(1, ...months.map((m) => m.expenses));
  return (
    <section className="card p-4 sm:p-5">
      <h2 className="mb-4 font-bold">Chiqim: oxirgi 6 oy</h2>
      <div className="flex h-40 items-end gap-2 sm:gap-4">
        {months.map((m) => (
          <div
            key={m.month}
            className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
            title={`${monthLabel(m.month)}: ${sum(m.expenses)}`}
          >
            <span className="text-[11px] font-semibold tabular-nums text-ink-2">{m.expenses ? `${formatSum(Math.round(m.expenses / 1000))}k` : ""}</span>
            <div
              className="w-full max-w-12 rounded-t"
              style={{ height: `${(m.expenses / max) * 100}%`, minHeight: m.expenses ? 2 : 0, background: SERIES[1] }}
            />
            <span className="text-[11px] capitalize text-ink-3">{monthLabel(m.month).split(" ")[0].slice(0, 3)}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Oy chiqimi turlar bo'yicha: summa va ulushi */
function Breakdown({ month, m }: { month: string; m: FinanceMonth }) {
  const cats = EXPENSE_CATEGORIES.filter((c) => m.byCategory[c]).sort((a, b) => (m.byCategory[b] ?? 0) - (m.byCategory[a] ?? 0));
  return (
    <section className="card p-4 sm:p-5">
      <h2 className="mb-3 font-bold">
        <span className="capitalize">{monthLabel(month)}</span>: nimaga ketdi
      </h2>
      {cats.length ? (
        <ul className="space-y-3">
          {cats.map((c) => {
            const v = m.byCategory[c] ?? 0;
            const pct = m.expenses ? Math.round((v / m.expenses) * 100) : 0;
            return (
              <li key={c}>
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span>{EXPENSE_LABELS[c]}</span>
                  <span className="font-bold tabular-nums">
                    {sum(v)} <span className="font-normal text-ink-3">· {pct}%</span>
                  </span>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-surface-2">
                  <div className="h-full rounded-full" style={{ width: `${pct}%`, background: SERIES[1] }} />
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-lg bg-surface-2 px-3 py-4 text-center text-sm text-ink-3">Chiqim yo'q. «Chiqimlar» bo'limida qo'shing.</p>
      )}
    </section>
  );
}

/** Umumiy: asosiysi — chiqim nazorati. Kirim faqat esse tekshiruvi to'lovlari */
export function FinanceOverview({ month, onAi }: { month: string; onAi: () => void }) {
  const q = useQuery({ queryKey: ["finance", month], queryFn: () => financeApi.summary(month) });
  if (q.isPending) return <Spinner className="text-ink-4" />;
  if (q.isError) return <p className="text-sm text-red-600">{errMsg(q.error)}</p>;
  const s = q.data;
  const cur = s.months.at(-1);
  if (!cur) return null;
  const ch = change(cur.expenses, s.months.at(-2)?.expenses ?? 0);
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Kpi Icon={ArrowUpRight} label="Chiqim (shu oy)" value={formatSum(cur.expenses)} hint={ch.text} tone={ch.tone} />
        <button type="button" onClick={onAi} className="text-left">
          <Kpi
            Icon={Bot}
            label="AI sarfi (shu oy)"
            value={s.aiThisMonthUzs === null ? "—" : formatSum(s.aiThisMonthUzs)}
            hint="So'mda · batafsil «AI hisoblari»da →"
          />
        </button>
        <Kpi Icon={ArrowDownLeft} label="Esse kirimi (shu oy)" value={formatSum(cur.essays)} hint="Ustoz tekshiruvi uchun to'langan esselar" />
      </div>
      <Breakdown month={month} m={cur} />
      <Trend months={s.months} />
      {s.usdRate && (
        <p className="text-xs text-ink-4">
          Dollar kursi: {formatSum(Math.round(s.usdRate))} so'm ({s.usdRateSource === "manual" ? "qo'lda kiritilgan" : "Markaziy bank"})
        </p>
      )}
    </div>
  );
}
