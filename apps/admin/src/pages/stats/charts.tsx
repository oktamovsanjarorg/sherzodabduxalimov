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

interface ColumnsProps {
  series: { name: string; color: string }[];
  data: { key: string; label: string; title: string; values: number[] }[];
  format: (n: number) => string;
}

/** Bosilgan (telefon) yoki ustiga borilgan (sichqoncha) ustun; hech biri boʻlmasa `rest` */
export function useColumn(rest: number | null) {
  const [hover, setHover] = useState<number | null>(null);
  const [pinned, setPinned] = useState<number | null>(null);
  return {
    sel: hover ?? pinned ?? rest,
    leave: () => setHover(null),
    bind: (i: number) => ({
      onPointerEnter: (e: { pointerType: string }) => {
        if (e.pointerType === "mouse") setHover(i);
      },
      onClick: () => setPinned(pinned === i ? null : i),
    }),
  };
}

/**
 * Ustunli diagramma (seriyalar ustma-ust, oralig'ida 2px bo'shliq). Ustun ustiga olib borilsa yoki bosilsa yuqorida
 * uning aniq qiymatlari chiqadi, qayta bosilsa qaytadi; standart holatda oxirgi ustun ko'rsatiladi.
 */
export function Columns({ series, data, format }: ColumnsProps) {
  const { sel, leave, bind } = useColumn(data.length - 1);
  const sums = data.map((d) => d.values.reduce((s, v) => s + v, 0));
  const max = Math.max(1, ...sums);
  // Koʻp ustunda yozuvlar bir-biriga tegmasin: har nechanchisiga bittasi yoziladi
  const step = Math.ceil(data.length / 8);
  const gap = data.length > 8 ? "gap-0.5 sm:gap-2" : "gap-2 sm:gap-4";
  return (
    <div>
      <Values series={series} d={sel === null ? undefined : data[sel]} format={format} />
      <div className={`flex h-44 items-end border-b border-ds-line ${gap}`} onMouseLeave={leave}>
        {data.map((d, i) => (
          <button
            key={d.key}
            type="button"
            aria-pressed={i === sel}
            className={`flex h-full min-w-0 flex-1 flex-col justify-end rounded-t-md ${data.length > 8 ? "" : "px-1"} ${i === sel ? "bg-ds-soft" : ""}`}
            {...bind(i)}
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
      <div className={`mt-1 flex ${gap}`}>
        {data.map((d, i) => (
          <span
            key={d.key}
            className={`flex min-w-0 flex-1 justify-center whitespace-nowrap text-ds-xs ${i === sel ? "font-[650] text-ds-ink" : "text-ds-ink2"}`}
          >
            {(data.length - 1 - i) % step === 0 ? <ColumnLabel text={d.label} skip={(data.length - 1 - i) % 2 === 1} /> : ""}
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

/** Tor telefonda oy nomi uch harf, hafta sanasi esa bittadan oralatib: «sent…», «02…» boʻlib kesilmasin */
export function ColumnLabel({ text, skip }: { text: string; skip?: boolean }) {
  if (/\d/.test(text)) return <span className={skip ? "max-[374px]:hidden" : undefined}>{text}</span>;
  return (
    <>
      <span className="max-[374px]:hidden">{text}</span>
      <span className="hidden max-[374px]:inline">{text.length < 5 ? text : text.slice(0, 3)}</span>
    </>
  );
}

/** Tanlangan ustun qiymatlari (tooltip o'rnida) */
function Values({ series, d, format }: { series: ColumnsProps["series"]; d?: ColumnsProps["data"][number]; format: ColumnsProps["format"] }) {
  return (
    <div className="mb-3 flex min-h-[40px] flex-wrap items-center gap-x-4 gap-y-1 rounded-ds-ctl bg-ds-soft px-3 py-2 text-ds-sm">
      <span className="font-[650] first-letter:uppercase">{d?.title}</span>
      {series.map((s, i) => (
        <span key={s.name} className="flex items-center gap-1.5 text-ds-ink2">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />
          {s.name}: <b className="text-ds-ink">{format(d?.values[i] ?? 0)}</b>
        </span>
      ))}
    </div>
  );
}
