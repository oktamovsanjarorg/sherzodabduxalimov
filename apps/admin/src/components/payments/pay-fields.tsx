import { formatSum } from "@onatili/shared";
import { cx, Input } from "@onatili/ui";
import type { ReactNode } from "react";

/** Toʻlov oynalaridagi umumiy boʻlaklar: «Toʻladi» va «Qolgani» bir xil koʻrinsin */
export const Label = ({ children }: { children: ReactNode }) => <span className="text-ds-sm font-semibold text-ds-ink2">{children}</span>;

export const Hint = ({ bad, children }: { bad?: boolean; children: ReactNode }) => (
  <span className={cx("text-ds-sm", bad ? "text-ds-pen" : "text-ds-gold")}>{children}</span>
);

export const digitsOf = (v: string) => v.replace(/\D/g, "").slice(0, 9);

export function AmountField(p: { value: number; placeholder: string; onChange: (text: string) => void; children?: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <Label>Summa</Label>
      <span className="relative">
        <Input
          className="!pr-16 font-ds-serif !text-[24px] font-semibold !leading-tight"
          inputMode="numeric"
          aria-label="Summa (soʻm)"
          value={p.value ? formatSum(p.value) : ""}
          placeholder={p.placeholder}
          onChange={(e) => p.onChange(e.target.value)}
        />
        <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-ds-ink2">soʻm</span>
      </span>
      {p.children}
    </label>
  );
}
