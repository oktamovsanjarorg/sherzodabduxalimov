import { EXPENSE_CATEGORIES, EXPENSE_LABELS, formatSum, monthLabel, type FinanceMonth } from "@onatili/shared";
import { useQuery } from "@tanstack/react-query";
import { ArrowDownLeft, ArrowUpRight, Bot, PiggyBank, type LucideIcon } from "lucide-react";
import { errMsg } from "../../lib/api";
import { financeApi, SERIES } from "../../lib/finance-api";
import { Spinner } from "../ui";

const income = (m: FinanceMonth) => m.online + m.offline + m.essays;
const sum = (n: number) => `${formatSum(n)} so'm`;

function Kpi({ Icon, label, value, hint, tone }: { Icon: LucideIcon; label: string; value: string; hint: string; tone?: "bad" }) {
  return (
    <div className="card p-4">
      <p className="flex items-center gap-1.5 text-xs font-bold text-ink-3">
        <Icon size={14} /> {label}
      </p>
      <p className={`mt-1 text-2xl font-bold tracking-tight sm:text-3xl ${tone === "bad" ? "text-red-700" : ""}`}>{value}</p>
      <p className="mt-0.5 text-xs leading-snug text-ink-3">{hint}</p>
    </div>
  );
}

/** 6 oy: kirim va chiqim yonma-yon ustunlar (bitta o'q) */
function Trend({ months }: { months: FinanceMonth[] }) {
  const max = Math.max(1, ...months.flatMap((m) => [income(m), m.expenses]));
  return (
    <section className="card p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold">Oxirgi 6 oy</h2>
        <div className="flex gap-3 text-xs text-ink-2">
          {(["Kirim", "Chiqim"] as const).map((l, i) => (
            <span key={l} className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: SERIES[i] }} /> {l}
            </span>
          ))}
        </div>
      </div>
      <div className="flex h-44 items-end gap-2 sm:gap-4">
        {months.map((m) => (
          <div key={m.month} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
            <div className="flex h-full w-full items-end justify-center gap-0.5">
              {[income(m), m.expenses].map((v, i) => (
                <div
                  key={i}
                  title={`${monthLabel(m.month)} · ${i ? "Chiqim" : "Kirim"}: ${sum(v)}`}
                  className="w-full max-w-7 rounded-t"
                  style={{ height: `${(v / max) * 100}%`, minHeight: v ? 2 : 0, background: SERIES[i] }}
                />
              ))}
            </div>
            <span className="text-[11px] capitalize text-ink-3">{monthLabel(m.month).split(" ")[0].slice(0, 3)}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

export function FinanceOverview({ month, onAi }: { month: string; onAi: () => void }) {
  const q = useQuery({ queryKey: ["finance", month], queryFn: () => financeApi.summary(month) });
  if (q.isPending) return <Spinner className="text-ink-4" />;
  if (q.isError) return <p className="text-sm text-red-600">{errMsg(q.error)}</p>;
  const s = q.data;
  const cur = s.months.at(-1);
  if (!cur) return null;
  const inc = income(cur);
  const profit = inc - cur.expenses;
  const cats = EXPENSE_CATEGORIES.filter((c) => cur.byCategory[c]);
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi
          Icon={ArrowDownLeft}
          label="Kirim"
          value={formatSum(inc)}
          hint={`offline ${formatSum(cur.offline)} · online ${formatSum(cur.online + cur.essays)}`}
        />
        <Kpi
          Icon={ArrowUpRight}
          label="Chiqim"
          value={formatSum(cur.expenses)}
          hint={cur.expenses ? `${cats.length} turdagi xarajat` : "Bu oy chiqim kiritilmagan"}
        />
        <Kpi Icon={PiggyBank} label="Foyda" value={formatSum(profit)} hint="Kirim − chiqim, so'm" tone={profit < 0 ? "bad" : undefined} />
        <button type="button" onClick={onAi} className="text-left">
          <Kpi
            Icon={Bot}
            label="AI sarfi (shu oy)"
            value={s.aiThisMonthUzs === null ? "—" : formatSum(s.aiThisMonthUzs)}
            hint="Taxminiy, tokenlardan · batafsil →"
          />
        </button>
      </div>
      <Trend months={s.months} />
      <section className="card p-4 sm:p-5">
        <h2 className="mb-3 font-bold">
          <span className="capitalize">{monthLabel(month)}</span>: nimaga ketdi
        </h2>
        {cats.length ? (
          <ul className="divide-y divide-line">
            {cats.map((c) => (
              <li key={c} className="flex items-center justify-between py-2 text-sm">
                <span>{EXPENSE_LABELS[c]}</span>
                <span className="font-bold tabular-nums">{sum(cur.byCategory[c] ?? 0)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-lg bg-surface-2 px-3 py-4 text-center text-sm text-ink-3">Chiqim yo'q. «Chiqimlar» bo'limida qo'shing.</p>
        )}
        {s.usdRate && (
          <p className="mt-3 text-xs text-ink-4">
            Dollar kursi: {formatSum(Math.round(s.usdRate))} so'm ({s.usdRateSource === "manual" ? "qo'lda kiritilgan" : "Markaziy bank"})
          </p>
        )}
      </section>
    </div>
  );
}
