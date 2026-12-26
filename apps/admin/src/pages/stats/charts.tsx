import type { TeacherStats } from "@onatili/shared";
import { useState } from "react";

/** Diagramma ranglari (rang koʻrlikka tekshirilgan): moviy-yashil, toʻq sariq, binafsha */
export const SERIES = ["#0d9488", "#eb6834", "#6250d6"] as const;

/** Milliy sertifikat darajalari: har bir daraja nechta */
export function Levels({ levels }: { levels: TeacherStats["mocks"]["levels"] }) {
  const max = Math.max(1, ...levels.map((l) => l.count));
  return (
    <div className="flex h-36 items-end gap-2">
      {levels.map((l) => (
        <div
          key={l.code}
          className="flex h-full flex-1 flex-col items-center justify-end gap-1"
          title={`${l.code === "—" ? "46 dan kam" : `${l.code} daraja`}: ${l.count} ta`}
        >
          <span className="text-ds-xs font-[650]">{l.count || ""}</span>
          <div
            className="w-full max-w-[44px] rounded-t"
            style={{ height: `${(l.count / max) * 100}%`, minHeight: l.count ? 4 : 0, background: "rgb(var(--ds-brand))" }}
          />
          <span className="text-ds-xs font-[650] text-ds-ink2">{l.code === "—" ? "<46" : l.code}</span>
        </div>
      ))}
    </div>
  );
}

/**
 * Ustunli diagramma (seriyalar ustma-ust, oralig'ida 2px bo'shliq). Ustun ustiga olib borilsa (yoki bosilsa)
 * yuqoridagi qatorda aniq qiymatlar chiqadi; standart holatda oxirgi ustun ko'rsatiladi.
 */
export function Columns({
  series,
  data,
  format,
  total = false,
}: {
  series: { name: string; color: string }[];
  /** note: tanlangan ustun qiymatlari ostidagi izoh */
  data: { key: string; label: string; title: string; values: number[]; note?: string | null }[];
  format: (n: number) => string;
  total?: boolean;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const sel = hover ?? data.length - 1;
  const sums = data.map((d) => d.values.reduce((s, v) => s + v, 0));
  const max = Math.max(1, ...sums);
  const cur = data[sel];
  return (
    <div>
      {/* Qiymatlar qatori (tooltip o'rnida) */}
      <div className="mb-3 flex min-h-[40px] flex-wrap items-center gap-x-4 gap-y-1 rounded-ds-ctl bg-ds-soft px-3 py-2 text-ds-sm">
        <span className="font-[650] first-letter:uppercase">{cur?.title}</span>
        {series.map((s, i) => (
          <span key={s.name} className="flex items-center gap-1.5 text-ds-ink2">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />
            {s.name}: <b className="text-ds-ink">{format(cur?.values[i] ?? 0)}</b>
          </span>
        ))}
        {total && (
          <span className="text-ds-ink2">
            Jami: <b className="text-ds-ink">{format(sums[sel] ?? 0)}</b>
          </span>
        )}
        {cur?.note && <span className="basis-full text-ds-xs text-ds-ink2">{cur.note}</span>}
      </div>
      <div className="flex h-44 items-end gap-2 border-b border-ds-line sm:gap-4" onMouseLeave={() => setHover(null)}>
        {data.map((d, i) => (
          <button
            key={d.key}
            type="button"
            className={`flex h-full flex-1 flex-col justify-end rounded-t-md px-1 ${i === sel ? "bg-ds-soft" : ""}`}
            onMouseEnter={() => setHover(i)}
            onFocus={() => setHover(i)}
            onClick={() => setHover(i)}
            aria-label={`${d.title}: ${series.map((s, k) => `${s.name} ${format(d.values[k])}`).join(", ")}`}
          >
            <div className="mx-auto flex w-full max-w-[48px] flex-col-reverse gap-[2px]" style={{ height: `${(sums[i] / max) * 100}%` }}>
              {d.values.map((v, k) =>
                v > 0 ? (
                  <div
                    key={k}
                    className={k === d.values.length - 1 || d.values.slice(k + 1).every((x) => x === 0) ? "rounded-t" : ""}
                    style={{ flexGrow: v, flexBasis: 0, minHeight: 3, background: series[k].color }}
                  />
                ) : null,
              )}
            </div>
          </button>
        ))}
      </div>
      <div className="mt-1 flex gap-2 sm:gap-4">
        {data.map((d, i) => (
          <span key={d.key} className={`flex-1 truncate text-center text-ds-xs ${i === sel ? "font-[650] text-ds-ink" : "text-ds-ink2"}`}>
            {d.label}
          </span>
        ))}
      </div>
      {/* Legenda */}
      <div className="mt-3 flex flex-wrap gap-4 text-ds-xs text-ds-ink2">
        {series.map((s) => (
          <span key={s.name} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />
            {s.name}
          </span>
        ))}
      </div>
    </div>
  );
}
