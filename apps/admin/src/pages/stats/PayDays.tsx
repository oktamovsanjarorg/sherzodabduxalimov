import {
  type DateRange,
  dayLine,
  dayTicks,
  formatMoney,
  labelledDays,
  mln,
  payDays,
  type PayDays as Days,
  type PaymentInsights as Insights,
} from "@onatili/shared";
import { Card, CardHead, cx } from "@onatili/ui";
import { type MouseEvent, useMemo, useState } from "react";
import { MONEY } from "./MoneyChart";

/** Ustun va uning tepasidagi yozuv uchun joy, px */
const [PLOT, TOP] = [128, 20];

/** Pul qaysi kunlarda olingan. Bir necha oy tanlansa oyning kunlari boʻyicha yigʻiladi */
export function PayDays({ d, className }: { d: Insights; className?: string }) {
  const p = useMemo(() => payDays(d.days.list, d.range), [d.days.list, d.range]);
  if (!p.best) return null;
  return (
    <Card className={className} data-testid="pay-days">
      <CardHead title="Toʻlov kunlari" className="!mb-1" right={<span className="flex-none text-ds-sm text-ds-ink2">mln soʻmda</span>} />
      <Chart p={p} range={d.range} />
      {d.days.outsideUzs > 0 && (
        <p className="mt-2 text-ds-sm text-ds-ink2">Yana {formatMoney(d.days.outsideUzs)} shu davr uchun, lekin undan oldin yoki keyin olingan</p>
      )}
    </Card>
  );
}

/** Kun ustunlari ingichka: barmoq qayerga tegsa, eng yaqin toʻlov kuni tanlanadi. Klaviaturada har bosish keyingi kunga oʻtadi */
function Chart({ p, range }: { p: Days; range: DateRange }) {
  const [picked, setPicked] = useState<number | null>(null);
  const span = p.last - p.first + 1;
  const max = Math.max(1, ...p.days.map((x) => x.amountUzs));
  const wide = Math.max(...p.days.map((x) => mln(x.amountUzs).length)) > 3;
  // Eng tor telefonda (320) bir kunga ~8px toʻgʻri keladi: shunga qarab yozuvlar siyraklashadi
  const perDay = 252 / span;
  const labelled = labelledDays(p.days, Math.ceil((wide ? 32 : 24) / perDay), Math.max(1, Math.ceil((wide ? 20 : 15) / perDay)));
  const ticks = dayTicks(p, labelled);
  const chosen = p.days.find((x) => x.n === picked);
  const x = (n: number) => `${((n - p.first + 0.5) / span) * 100}%`;
  const pick = (e: MouseEvent<HTMLButtonElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const i = p.days.findIndex((d) => d.n === picked);
    if (e.detail === 0) return setPicked(p.days[(i + 1) % p.days.length]?.n ?? null);
    const at = p.first - 0.5 + ((e.clientX - box.left) / box.width) * span;
    const near = p.days.reduce((a, b) => (Math.abs(b.n - at) < Math.abs(a.n - at) ? b : a));
    setPicked(near.n === picked ? null : near.n);
  };
  return (
    <>
      <p aria-live="polite" className="text-ds-sm text-ds-ink2">
        {chosen ? dayLine(chosen.n, chosen.amountUzs, range, p.several) : p.best}
      </p>
      <button
        type="button"
        aria-label="Toʻlov kunlari diagrammasi"
        onClick={pick}
        className="relative mt-3 block w-full border-b border-ds-line"
        style={{ height: PLOT + TOP }}
      >
        {p.days.map((d) => (
          <span
            key={d.n}
            data-day={d.n}
            className="absolute bottom-0 flex -translate-x-1/2 flex-col items-center"
            style={{ left: x(d.n), width: `${Math.min(6, 66 / span)}%` }}
          >
            {(labelled.has(d.n) || d.n === picked) && (
              <span className={cx("whitespace-nowrap text-[12px] font-[650] leading-5", labelled.has(d.n) ? "" : "rounded bg-ds-paper px-0.5")}>
                {mln(d.amountUzs)}
              </span>
            )}
            <span
              className={cx("w-full rounded-t", MONEY.got, picked !== null && d.n !== picked && "opacity-45")}
              style={{ height: Math.max(3, (d.amountUzs / max) * PLOT) }}
            />
          </span>
        ))}
      </button>
      <div aria-hidden="true" className="relative h-5 text-ds-xs text-ds-ink2">
        {ticks.map((n) => (
          <span key={n} className="absolute top-1 -translate-x-1/2" style={{ left: x(n) }}>
            {n}
          </span>
        ))}
      </div>
    </>
  );
}
