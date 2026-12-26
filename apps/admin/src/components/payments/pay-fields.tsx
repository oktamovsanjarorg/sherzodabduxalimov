import { formatMoney, formatSum } from "@onatili/shared";
import { Button, cx, Input } from "@onatili/ui";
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

export type PayMethod = "Naqd" | "Kartaga" | "Chegirma";

/**
 * Pul qanday olingani: bosilganda darrov yoziladi. Hech biri oldindan tanlab qoʻyilmaydi (Sanjar qarori, 2026-12-26): karta puli
 * indamay «Naqd» boʻlib ketmasin. Oylikdan kam summada `discount`: qolgani kutilmaydi
 */
export function PayButtons(p: { sum: number; disabled: boolean; discount?: boolean; onPay: (m: PayMethod) => void }) {
  const button = (m: PayMethod, className?: string) => (
    <Button full variant={m === "Chegirma" ? "sec" : "primary"} className={className} disabled={p.disabled} onClick={() => p.onPay(m)}>
      {m}
    </Button>
  );
  return (
    <div role="group" aria-label="Qanday toʻladi" className="flex flex-col gap-2">
      <p className="text-center font-semibold">{p.sum ? `${formatMoney(p.sum)}, qanday toʻladi?` : "Summani yozing"}</p>
      <div className="grid grid-cols-2 gap-2">
        {button("Naqd")}
        {button("Kartaga")}
      </div>
      {p.discount && button("Chegirma")}
    </div>
  );
}
