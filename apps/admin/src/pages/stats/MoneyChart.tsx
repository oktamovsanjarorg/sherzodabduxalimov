import { formatMoney, labelledDays, splitIncome } from "@onatili/shared";
import { cx } from "@onatili/ui";
import type { ReactNode } from "react";
import { ColumnLabel, useColumn } from "./charts";

/** Pul diagrammalarining ranglari: yozuvi oʻqiladigan juftlik bilan */
export const MONEY = {
  got: "bg-[#0d9488] text-white",
  spent: "bg-[#b9c4bc] text-[#16211c]",
  left: "bg-[#e2a5a0] text-[#16211c]",
  partial: "bg-[#d99a2b] text-[#16211c]",
  debtor: "bg-[#b3261e] text-white",
  waiting: "bg-[#8fb8b2] text-[#16211c]",
  free: "bg-[#d3dcd6] text-[#16211c]",
} as const;

export const Legend = ({ items, unit, className }: { items: [keyof typeof MONEY, string][]; unit?: string; className?: string }) => (
  <p className={cx("flex flex-wrap items-center gap-x-4 gap-y-1 text-ds-xs text-ds-ink2", className)}>
    {items.map(([color, name]) => (
      <span key={name} className="flex items-center gap-1.5">
        <i aria-hidden="true" className={cx("size-2.5 rounded-sm", MONEY[color])} />
        {name}
      </span>
    ))}
    {unit && <span>{unit}</span>}
  </p>
);

export interface MoneyMonth {
  key: string;
  /** Ustun ostida: «dekabr» */
  label: string;
  title: string;
  totalUzs: number;
  spentUzs: number;
}

/** Ustun uchun joy va uning tepasidagi yozuv, px. Boʻlak shundan past boʻlsa ichiga son sigʻmaydi */
const [PLOT, TOP, FITS] = [168, 24, 20];

/**
 * «Umumiy»dagi pul: har oy bitta ustun, pastda qoʻlda qolgani, ustida xarajat, tepasida jami. Ustun bosilsa tafsilot oʻsha oyniki,
 * qayta bosilsa qaytadi. Koʻp oyda sonlar oralatib yoziladi
 */
export function MoneyColumns({ data, rest, detail }: { data: MoneyMonth[]; rest: number | null; detail: (i: number | null) => ReactNode }) {
  const { sel, leave, bind } = useColumn(rest);
  const max = Math.max(1, ...data.map((d) => d.totalUzs));
  const step = Math.ceil(data.length / 8);
  // Ingichka ustunlarda yozuv yonidagi balandroq ustunga chiqib ketmasin: faqat joyi borlari yoziladi
  const n = data.length;
  const sums = labelledDays(
    data.map((d, i) => ({ n: i, amountUzs: d.totalUzs })),
    n > 8 ? Math.ceil(n / 5) : 1,
    n > 8 ? Math.ceil(n / 11) : 1,
  );
  const shown = (i: number) => (data.length - 1 - i) % step === 0;
  const gap = data.length > 8 ? "gap-0.5 sm:gap-2" : data.length > 3 ? "gap-1 sm:gap-4" : "gap-4";
  const spent = data.some((d) => d.spentUzs > 0);
  return (
    <div>
      {detail(sel)}
      <div className={cx("flex items-end border-b border-ds-line", gap)} style={{ height: PLOT + TOP }} onMouseLeave={leave}>
        {data.map((d, i) => (
          <MoneyColumn
            key={d.key}
            d={d}
            scale={PLOT / max}
            size={data.length <= 3 ? "few" : data.length <= 8 ? "some" : "many"}
            label={sums.has(i)}
            selected={i === sel}
            {...bind(i)}
          />
        ))}
      </div>
      <div className={cx("mt-1 flex", gap)}>
        {data.map((d, i) => (
          <span
            key={d.key}
            className={cx("flex min-w-0 flex-1 justify-center whitespace-nowrap text-ds-xs", i === sel ? "font-[650] text-ds-ink" : "text-ds-ink2")}
          >
            {shown(i) && <ColumnLabel text={d.label} />}
          </span>
        ))}
      </div>
      <Legend
        className="mt-3"
        unit="mln soʻmda"
        items={
          spent
            ? [
                ["spent", "Xarajat"],
                ["got", "Qoʻlda qolgani"],
              ]
            : [["got", "Tushgan pul"]]
        }
      />
    </div>
  );
}

interface ColumnProps {
  d: MoneyMonth;
  scale: number;
  /** few: tepasida «6 mln», some: faqat son, many: ustun ingichka, ichiga son yozilmaydi */
  size: "few" | "some" | "many";
  label: boolean;
  selected: boolean;
  onClick: () => void;
  onPointerEnter: (e: { pointerType: string }) => void;
}

function MoneyColumn({ d, scale, size, label, selected, ...on }: ColumnProps) {
  const s = splitIncome(d.totalUzs, d.spentUzs);
  const inside = (part: number, text: string) => size !== "many" && d.spentUzs > 0 && part * scale >= FITS && text;
  const spoken = d.spentUzs ? `, xarajat ${formatMoney(d.spentUzs)}, qoʻlda qolgani ${formatMoney(d.totalUzs - d.spentUzs)}` : "";
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={`${d.title}: jami ${formatMoney(d.totalUzs)}${spoken}`}
      className={cx("flex h-full min-w-0 flex-1 flex-col items-center justify-end rounded-t-md", selected && "bg-ds-soft")}
      {...on}
    >
      {d.totalUzs > 0 && label && (
        <span className={cx("w-max font-[650] leading-6", size === "few" ? "text-ds-sm" : "text-[12px]")}>
          {s.labels.total}
          {size === "few" && " mln"}
        </span>
      )}
      <span className="flex w-full max-w-[56px] flex-col gap-[2px] overflow-hidden rounded-t text-[12px] font-[650]">
        {s.spent > 0 && (
          <span className={cx("grid place-items-center", MONEY.spent)} style={{ height: Math.max(3, s.spent * scale) }}>
            {inside(s.spent, s.labels.spent)}
          </span>
        )}
        {s.net > 0 && (
          <span className={cx("grid place-items-center", MONEY.got)} style={{ height: Math.max(3, s.net * scale - (s.spent > 0 ? 2 : 0)) }}>
            {inside(s.net, s.labels.net)}
          </span>
        )}
      </span>
    </button>
  );
}

export interface Part {
  color: keyof typeof MONEY;
  value: number;
  text: string;
}

/** Boʻlakli chiziq: ulushlar yonma-yon, soni ichida. Juda kichik boʻlak ham soni sigʻadigan enda qoladi */
export function Split({ parts, label, empty }: { parts: Part[]; label: string; empty?: string }) {
  const shown = parts.filter((p) => p.value > 0);
  return (
    <span role="img" aria-label={label} className="flex h-[26px] w-full gap-[2px] overflow-hidden rounded-md text-ds-xs font-[650]">
      {shown.map((p) => (
        <span
          key={p.color}
          className={cx("grid place-items-center overflow-hidden whitespace-nowrap", MONEY[p.color])}
          style={{ flexGrow: p.value, flexBasis: 0, minWidth: `calc(${p.text.length}ch + 10px)` }}
        >
          {p.text}
        </span>
      ))}
      {!shown.length && <span className="grid w-full place-items-center bg-ds-track font-normal text-ds-ink2">{empty}</span>}
    </span>
  );
}
