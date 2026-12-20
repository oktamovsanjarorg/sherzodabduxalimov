import type { ReactNode } from "react";
import { cx, FOCUS } from "./cx";

/** Varaq ustidagi belgi: joyi varaq oʻlchamiga nisbatan (0..1) */
export interface SheetMark {
  x: number;
  y: number;
  /** Tagiga chizilgan qism eni (0..1). Berilmasa qisqa chiziq */
  width?: number;
  /** Xato turi: «vergul», «imlo» */
  label: string;
}

/** Rasm kelguncha: chiziqli daftar va qizil hoshiya (qogʻoz rangi mavzuga bogʻliq emas: varaq doim oq) */
const PAPER =
  "linear-gradient(to right, transparent 13%, #e7b4ae 13% calc(13% + 1.5px), transparent 0), repeating-linear-gradient(to bottom, #fffefa 0 19px, #cfdbe6 19px 20px)";

function Mark({ m }: { m: SheetMark }) {
  const w = m.width ?? 0.1;
  // Yorliq chiziq ostida; oʻng chetga yaqin boʻlsa oʻngdan tekislanadi (varaqdan chiqib ketmasin)
  const right = m.x + w > 0.62;
  return (
    <span className="absolute h-0 border-b-2 border-ds-pen-fill" style={{ left: `${m.x * 100}%`, top: `${m.y * 100}%`, width: `${w * 100}%` }}>
      <span
        className={cx(
          "absolute top-1 whitespace-nowrap rounded border border-ds-pen-fill bg-white px-1 py-px font-ds text-[11px] font-semibold leading-none text-[#b3261e]",
          right ? "right-0" : "left-0",
        )}
      >
        {m.label}
      </span>
    </span>
  );
}

export interface SheetImageProps {
  /** Rasm manzili. Berilmasa (yuklanmoqda) chiziqli daftar chiziladi */
  src?: string;
  /** Masalan: «1-varaq» */
  alt: string;
  marks?: readonly SheetMark[];
  /** Kichik koʻrinish (72px): varaqlar qatori uchun, belgisiz */
  thumb?: boolean;
  onClick?: () => void;
  className?: string;
  /** Rasmning balandligi / eni: berilsa varaq rasm shaklida chiqadi (belgilar rasmning oʻzida turadi, kesilmaydi). Standart 4:3 (3/4 varaq) */
  ratio?: number;
  /** Belgilar ustidan chiziladigan qoʻshimcha qatlam (masalan, ustozning qalam chiziqlari) */
  children?: ReactNode;
}

/** Qoʻlyozma varaq va ustidagi ustoz belgilari. Bosilsa kattalashtirish ilovaning ishi (`onClick`) */
export function SheetImage({ src, alt, marks = [], thumb, onClick, className, ratio, children }: SheetImageProps) {
  const box = cx(
    "relative block overflow-hidden rounded-lg border border-ds-line",
    ratio ? "" : "aspect-[3/4]",
    thumb ? "w-[72px] flex-none" : "w-full",
    className,
  );
  const style = { background: PAPER, ...(ratio ? { aspectRatio: `1 / ${ratio}` } : {}) };
  const body: ReactNode = (
    <>
      {src ? <img src={src} alt="" loading="lazy" draggable={false} className="absolute inset-0 size-full object-cover" /> : null}
      {thumb ? null : marks.map((m, i) => <Mark key={i} m={m} />)}
      {thumb ? null : children}
    </>
  );
  const label = marks.length && !thumb ? `${alt}, ustoz belgilagan ${marks.length} ta xato: ${marks.map((m) => m.label).join(", ")}` : alt;
  if (onClick) {
    return (
      <button type="button" aria-label={label} onClick={onClick} className={cx(box, FOCUS)} style={style}>
        {body}
      </button>
    );
  }
  return (
    <span role="img" aria-label={label} className={box} style={style}>
      {body}
    </span>
  );
}

/** «Varaq qoʻshish»: varaq oʻlchamidagi uzuq ramkali tugma */
export function SheetAdd({ thumb, onClick, children = "Varaq qoʻshish" }: { thumb?: boolean; onClick: () => void; children?: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        "grid aspect-[3/4] place-items-center rounded-lg border-[1.5px] border-dashed border-ds-brand bg-ds-soft p-1 text-center text-[13px] font-semibold text-ds-brand-ink",
        thumb ? "w-[72px] flex-none" : "w-full",
        FOCUS,
      )}
    >
      {children}
    </button>
  );
}
