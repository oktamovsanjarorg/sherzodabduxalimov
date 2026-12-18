import type { CSSProperties } from "react";
import { cx } from "./cx";
import { useSurface } from "./surface";

/** Mezonning bitta bandi. `@onatili/shared` dagi EssayBand shu shaklga mos (paket unga bogʻlanmagan) */
export interface Band {
  score: number;
  max: number;
  /** Boʻlim nomi: ketma-ket bir xil boʻlimli bandlar bitta guruh boʻlib chiziladi */
  group: string;
}

/** Bandning ulushi shundan oshmasa, u zaif: qizil chiziladi (2 balldan 0,5) */
export const LOW_BAND = 0.25;
/** Rasmiy mezonning 5 boʻlimi, qisqa nomda (ustun ostidagi yozuv) */
export const BAND_GROUPS = ["Topshiriq", "Yaxlitlik", "Savod", "Uslub", "Lugʻat"] as const;

/** 21.5 -> «21,5» (oʻzbekcha kasr vergul bilan) */
export const fmtScore = (n: number) => String(Math.round(n * 10) / 10).replace(".", ",");

const share = (b: Band) => (b.max > 0 ? Math.min(1, Math.max(0, b.score / b.max)) : 0);

function grouped(bands: readonly Band[]): Band[][] {
  const out: Band[][] = [];
  for (const b of bands) {
    const last = out[out.length - 1];
    if (last && last[0]?.group === b.group) last.push(b);
    else out.push([b]);
  }
  return out;
}

const v = (name: string) => `rgb(var(--ds-${name}))`;
const fill = (color: string, empty: string, s: number) => `linear-gradient(to top, ${color} ${s * 100}%, ${empty} 0)`;

/** Ustun boʻyogʻi. Siyoh: toʻla rang (zaif band qizil). Qalam: shtrix va uzuq ramka. Toʻq blokda: oq */
function barStyle(b: Band, ai: boolean, deep: boolean): CSSProperties {
  const s = share(b);
  if (ai) {
    return {
      background: `repeating-linear-gradient(135deg, ${v("pencil")} 0 1.5px, transparent 1.5px 5px) bottom / 100% ${s * 100}% no-repeat`,
      outline: `1.5px dashed ${v("pencil")}`,
      outlineOffset: "-1.5px",
    };
  }
  if (deep) return { background: fill("#fff", "rgb(255 255 255 / 0.2)", s) };
  if (s <= LOW_BAND) return { background: fill(v("pen"), v("pen-soft"), s) };
  return { background: fill(v("siyoh"), v("track"), s) };
}

const SIZE = {
  /** Roʻyxat qatorida: 12 ta ingichka ustun */
  mini: { wrap: "inline-flex gap-1", group: "gap-[1.5px]", bar: "h-[22px] w-[7px] rounded-sm" },
  /** Jadval va guruh tahlilida */
  mid: { wrap: "flex w-[190px] gap-[5px]", group: "gap-0.5", bar: "h-[30px] flex-1 rounded-[3px]" },
  md: { wrap: "flex w-full gap-[7px]", group: "gap-0.5", bar: "h-10 flex-1 rounded-[3px]" },
  /** Natija sahifasida */
  wide: { wrap: "flex w-full gap-[7px]", group: "gap-0.5", bar: "h-14 flex-1 rounded-[3px]" },
} as const;

export interface BandsProps {
  bands: readonly Band[];
  /** AI taxmini: qalamda (uzuq ramka, shtrix). Standart: ustoz bahosi, siyohda */
  ai?: boolean;
  size?: keyof typeof SIZE;
  /** Ustunlar ostida boʻlim nomlari (faqat md va wide) */
  showKey?: boolean;
  className?: string;
}

/**
 * Mezon chizigʻi: essening 12 bandi 12 ustun boʻlib, boʻlimlar boʻyicha guruhlangan. Ustun balandligi: band bali.
 * Oʻquvchi, ota-ona va ustoz bir xil belgini koʻradi. Baholanmagan esse (bandlar boʻsh) uchun hech narsa chizilmaydi.
 */
export function Bands({ bands, ai, size = "md", showKey, className }: BandsProps) {
  const deep = useSurface() === "deep";
  if (!bands.length) return null;
  const groups = grouped(bands);
  const total = bands.reduce((s, b) => s + b.score, 0);
  const max = bands.reduce((s, b) => s + b.max, 0);
  const sz = SIZE[size];
  const label = `${ai ? "AI taxmini" : "Ustoz bahosi"}: ${bands.length} band boʻyicha ball, jami ${fmtScore(total)} / ${fmtScore(max)}`;
  const chart = (
    <span role="img" aria-label={label} data-variant={ai ? "ai" : "ink"} className={cx("items-end", sz.wrap, !showKey && className)}>
      {groups.map((g, gi) => (
        <span key={gi} className={cx("flex", sz.group)} style={size === "mini" ? undefined : { flex: g.length }}>
          {g.map((b, i) => (
            <i key={i} data-low={!ai && !deep && share(b) <= LOW_BAND ? "" : undefined} className={cx("block", sz.bar)} style={barStyle(b, !!ai, deep)} />
          ))}
        </span>
      ))}
    </span>
  );
  if (!showKey || size === "mini" || size === "mid") return chart;
  return (
    <div className={cx("flex flex-col gap-1.5", className)}>
      {chart}
      <div aria-hidden="true" className={cx("flex gap-[7px] text-ds-nav", deep ? "text-ds-on-deep" : "text-ds-ink2")}>
        {groups.map((g, gi) => (
          <span key={gi} className="min-w-0 overflow-hidden whitespace-nowrap" style={{ flex: g.length }}>
            {groups.length === BAND_GROUPS.length ? BAND_GROUPS[gi] : g[0]?.group}
          </span>
        ))}
      </div>
    </div>
  );
}
