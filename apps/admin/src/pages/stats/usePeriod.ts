import { type DateRange, rangeKind, type RangeKind, tashkentToday, thisMonthRange, threeMonths, YMD_RE } from "@onatili/shared";
import { useSearchParams } from "react-router-dom";

export interface Period {
  kind: RangeKind;
  /** «Hammasi»da null: boshini server aytadi */
  range: DateRange | null;
  /** Serverga so'rov: hamma blok shu bitta davrdan */
  query: string;
}

function read(p: URLSearchParams, today: string): Period {
  if (p.get("davr") === "hammasi") return { kind: "ALL", range: null, query: "range=all" };
  const [from, to] = [p.get("dan") ?? "", p.get("gacha") ?? ""];
  const custom = YMD_RE.test(from) && YMD_RE.test(to) && from <= to && from <= today;
  const range = custom ? { from, to: to > today ? today : to } : p.get("davr") === "3oy" ? threeMonths(today) : thisMonthRange(today);
  return { kind: rangeKind(range, today), range, query: `from=${range.from}&to=${range.to}` };
}

/** Statistikada tanlangan davr: manzilda turadi, «Umumiy» va «Toʻlovlar tahlili» uchun bitta, orqaga qaytganda ham saqlanadi */
export function usePeriod() {
  const [params, setParams] = useSearchParams();
  const today = tashkentToday();
  const set = (next: DateRange | "ALL") =>
    setParams(
      (prev) => {
        const p = new URLSearchParams(prev);
        for (const k of ["davr", "dan", "gacha"]) p.delete(k);
        const kind = next === "ALL" ? "ALL" : rangeKind(next, today);
        if (kind === "ALL") p.set("davr", "hammasi");
        else if (kind === "THREE") p.set("davr", "3oy");
        else if (kind === "CUSTOM" && next !== "ALL") {
          p.set("dan", next.from);
          p.set("gacha", next.to);
        }
        return p;
      },
      { replace: true },
    );
  return { ...read(params, today), today, set };
}
