import { type DateRange, formatDay, rangePresets, thisMonthRange, threeMonths } from "@onatili/shared";
import { Button, Calendar, cx, Segment, Sheet } from "@onatili/ui";
import { useState } from "react";
import type { usePeriod } from "./usePeriod";

const KINDS = [
  { value: "MONTH", label: "Shu oy" },
  { value: "THREE", label: "3 oy" },
  { value: "ALL", label: "Hammasi" },
  { value: "CUSTOM", label: "Boshqa davr" },
] as const;

/** Statistika tepasidagi davr tanlash. «Boshqa davr» har bosilganda oynani ochadi */
export function PeriodPicker({ period, shown }: { period: ReturnType<typeof usePeriod>; shown: DateRange | null }) {
  const [open, setOpen] = useState(false);
  const { today, set } = period;
  return (
    <>
      <Segment
        label="Davr"
        className="md:max-w-md"
        options={KINDS}
        value={period.kind}
        onChange={(k) => {
          if (k === "CUSTOM") setOpen(true);
          else set(k === "ALL" ? "ALL" : k === "THREE" ? threeMonths(today) : thisMonthRange(today));
        }}
      />
      {open && <PeriodSheet start={period.range ?? shown ?? thisMonthRange(today)} today={today} onClose={() => setOpen(false)} onPick={set} />}
    </>
  );
}

function PeriodSheet({ start, today, onClose, onPick }: { start: DateRange; today: string; onClose: () => void; onPick: (r: DateRange) => void }) {
  const [range, setRange] = useState(start);
  const [side, setSide] = useState<"from" | "to">("to");
  // Maydon bosilganda taqvim oʻsha kunning oyiga oʻtadi; kun tanlanganda oʻz joyida qoladi
  const [jump, setJump] = useState(0);
  const apply = (r: DateRange) => (onPick(r), onClose());
  const pick = (d: string) => {
    if (side === "from") {
      setRange({ from: d, to: d > range.to ? d : range.to });
      setSide("to");
    } else setRange(d < range.from ? { from: d, to: d } : { ...range, to: d });
  };
  return (
    <Sheet open onClose={onClose} title="Davrni belgilang">
      <div className="flex flex-wrap gap-2">
        {rangePresets(today).map((p) => (
          <button
            key={p.label}
            type="button"
            className="h-10 whitespace-nowrap rounded-full bg-ds-soft px-[13px] text-[14px] font-[550]"
            onClick={() => apply(p.range)}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        {(["from", "to"] as const).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={side === k}
            onClick={() => (setSide(k), setJump(jump + 1))}
            className={cx("rounded-ds-ctl border-[1.5px] px-3.5 py-2 text-left", side === k ? "border-ds-brand" : "border-ds-line")}
          >
            <span className="block text-ds-sm text-ds-ink2">{k === "from" ? "Boshi" : "Oxiri"}</span>
            <span className="block font-[650]">{formatDay(range[k], { today })}</span>
          </button>
        ))}
      </div>
      <div>
        <Calendar key={jump} value={range[side]} range={range} max={today} onPick={pick} />
      </div>
      <Button full onClick={() => apply(range)}>
        Koʻrsatish
      </Button>
    </Sheet>
  );
}
