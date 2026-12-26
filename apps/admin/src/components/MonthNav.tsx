import { currentMonth, monthLabel } from "@onatili/shared";
import { IconButton } from "@onatili/ui";
import { ChevronLeft, ChevronRight } from "lucide-react";

const shiftMonth = (m: string, by: number) => {
  const d = new Date(`${m}-15T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + by);
  return d.toISOString().slice(0, 7);
};
/** «Dekabr 2026» */
export const monthTitleOf = (m: string) => monthLabel(m).replace(/^./, (c) => c.toUpperCase());

/** Sarlavha yonidagi oyni almashtirish tugmalari; joriy oyda «keyingi» yoʻq */
export function MonthNav({ month, onChange }: { month: string; onChange: (m: string) => void }) {
  return (
    <div className="flex gap-1.5">
      <IconButton fill label="Oldingi oy" className="!bg-ds-paper" onClick={() => onChange(shiftMonth(month, -1))}>
        <ChevronLeft size={20} aria-hidden="true" />
      </IconButton>
      {month < currentMonth() && (
        <IconButton fill label="Keyingi oy" className="!bg-ds-paper" onClick={() => onChange(shiftMonth(month, 1))}>
          <ChevronRight size={20} aria-hidden="true" />
        </IconButton>
      )}
    </div>
  );
}
