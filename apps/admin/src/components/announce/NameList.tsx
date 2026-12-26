import { cx } from "@onatili/ui";
import { ChevronDown } from "lucide-react";
import { useState, type ReactNode } from "react";
import { FOCUS, PanelSearch } from "../PanelUi";

/** Shundan koʻp ism boʻlsa, qidiruv chiqadi */
const SEARCH_FROM = 15;

export interface NameLine {
  key: string;
  name: string;
  sub?: string;
}

/** Bosilsa ochiladigan ismlar roʻyxati: «Yetdi · 345», «Botga kirmagan · 2» */
export function NameList({ title, lines, total, open: first = false }: { title: ReactNode; lines: readonly NameLine[]; total: number; open?: boolean }) {
  const [open, setOpen] = useState(first);
  if (!total) return null;
  return (
    <div className="border-b border-ds-line">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={cx("flex min-h-[48px] w-full items-center justify-between gap-3 text-left text-[15px]", FOCUS)}
      >
        <span className="min-w-0">{title}</span>
        <ChevronDown size={18} aria-hidden="true" className={cx("flex-none text-ds-ink2 transition-transform", open && "rotate-180")} />
      </button>
      {open && <Names lines={lines} total={total} />}
    </div>
  );
}

/** Ismlar, koʻp boʻlsa qidiruvi bilan */
export function Names({ lines, total }: { lines: readonly NameLine[]; total: number }) {
  const [q, setQ] = useState("");
  const term = q.trim().toLowerCase();
  const shown = term ? lines.filter((l) => `${l.name} ${l.sub ?? ""}`.toLowerCase().includes(term)) : lines;
  const rest = term ? 0 : total - lines.length;
  return (
    <>
      {lines.length > SEARCH_FROM && <PanelSearch label="Ism boʻyicha" value={q} onChange={(e) => setQ(e.target.value)} />}
      <ul className="max-h-[min(240px,26dvh)] overflow-y-auto overscroll-contain pb-1">
        {shown.map((l) => (
          <li key={l.key} className="py-1.5 text-[15px] leading-snug [overflow-wrap:anywhere]">
            {l.name}
            {l.sub && <span className="block text-[13px] text-ds-ink2">{l.sub}</span>}
          </li>
        ))}
        {!shown.length && <li className="py-1.5 text-[14px] text-ds-ink2">Topilmadi</li>}
        {rest > 0 && <li className="py-1.5 text-[14px] text-ds-ink2">va yana {rest} kishi</li>}
      </ul>
    </>
  );
}
export const nameLines = (names: readonly string[]): NameLine[] => names.map((name, i) => ({ key: `${i}`, name }));
