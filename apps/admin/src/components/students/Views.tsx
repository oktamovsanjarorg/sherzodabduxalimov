import { studentViewSections, type StudentViewCounts, type StudentViewItem } from "@onatili/shared";
import { cx } from "@onatili/ui";
import { Check, ChevronDown, Users } from "lucide-react";
import { useState } from "react";
import { FOCUS, PanelSheet } from "../PanelUi";

type Props = { counts: StudentViewCounts; value: string; onChange: (view: string) => void };

/** «Kimlar koʻrinsin?» roʻyxati: telefonda oyna ichida, kompyuterda chap ustunda, tarkibi bitta */
export function ViewList({ counts, value, onChange }: Props) {
  return (
    <div role="radiogroup" aria-label="Kimlar koʻrinsin?" className="flex flex-col">
      {studentViewSections(counts).map((items, i) => (
        <div key={i} className={cx("flex flex-col", i > 0 && "mt-1.5 border-t border-ds-line pt-1.5")}>
          {items.map((v) => (
            <ViewRow key={v.id} v={v} on={v.id === value} onClick={() => onChange(v.id)} />
          ))}
        </div>
      ))}
    </div>
  );
}

function ViewRow({ v, on, onClick }: { v: StudentViewItem; on: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      onClick={onClick}
      className={cx(
        "flex min-h-[52px] items-center gap-3 rounded-ds-ctl px-3 py-2 text-left lg:min-h-[46px]",
        on ? "bg-ds-soft font-[650]" : "[@media(hover:hover)]:hover:bg-ds-soft/60",
        FOCUS,
      )}
    >
      <span className="min-w-0 flex-1">
        <span className="block break-words leading-[1.3]">{v.label}</span>
        {v.hint ? <span className="block text-ds-xs font-normal text-ds-ink2">{v.hint}</span> : null}
      </span>
      <span className={cx("flex-none text-[14px]", !on && "text-ds-ink2")}>{v.count}</span>
      <Check size={18} strokeWidth={2.4} aria-hidden="true" className={cx("flex-none text-ds-brand-ink", !on && "invisible")} />
    </button>
  );
}

/** Telefon: bitta qator, bosilsa oyna ochiladi */
export function ViewButton({ counts, value, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const now = studentViewSections(counts)
    .flat()
    .find((v) => v.id === value);
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className={cx("flex min-h-[52px] w-full items-center gap-3 rounded-ds-card border-[1.5px] border-ds-brand bg-ds-paper px-4 py-2 text-left", FOCUS)}
      >
        <Users size={20} aria-hidden="true" className="flex-none text-ds-brand-ink" />
        <span className="min-w-0 flex-1 break-words font-[650] leading-[1.3]">{now?.label}</span>
        <span className="flex-none text-ds-ink2">{now?.count}</span>
        <ChevronDown size={20} aria-hidden="true" className="flex-none" />
      </button>
      {open && (
        <PanelSheet title="Kimlar koʻrinsin?" onClose={() => setOpen(false)}>
          <div className="-mx-1.5">
            <ViewList
              counts={counts}
              value={value}
              onChange={(v) => {
                onChange(v);
                setOpen(false);
              }}
            />
          </div>
        </PanelSheet>
      )}
    </>
  );
}
