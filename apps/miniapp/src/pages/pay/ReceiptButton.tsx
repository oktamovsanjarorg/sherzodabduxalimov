import { cx } from "@onatili/ui";
import { Loader2, Upload } from "lucide-react";

/**
 * Pastdagi yagona amal: rasm tanlash oynasini ochadi.
 * label + sr-only input: Telegram webviewʼlarida dasturiy .click() fayl oynasini ochmasligi mumkin.
 * `quiet`: rasm tanlangan, endi «Boshqa rasm tanlash» (ikkinchi darajali)
 */
export function ReceiptButton({ onPick, busy, quiet }: { onPick: (f: File) => void; busy?: boolean; quiet?: boolean }) {
  const label = quiet ? "Boshqa rasm tanlash" : busy ? "Yuborilmoqda…" : "Chek rasmini yuborish";
  return (
    <label
      className={cx(
        "relative flex w-full cursor-pointer items-center justify-center gap-2 rounded-ds-ctl px-[18px] font-semibold active:opacity-80",
        "focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ds-brand-ink",
        quiet ? "min-h-ds-tap bg-ds-soft text-[14px] text-ds-brand-ink" : "min-h-ds-btn bg-ds-brand text-ds-base text-white",
        busy && "pointer-events-none opacity-60",
      )}
    >
      {!quiet && (busy ? <Loader2 size={20} className="animate-spin" aria-hidden="true" /> : <Upload size={20} aria-hidden="true" />)}
      {label}
      <input
        type="file"
        accept="image/*"
        className="sr-only"
        disabled={busy}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) onPick(f);
        }}
      />
    </label>
  );
}
