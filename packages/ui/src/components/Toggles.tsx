import type { ReactNode } from "react";
import { cx, FOCUS } from "./cx";

/**
 * Yoqish-o'chirish: darhol saqlanadi, shuning uchun yonida natijasi yozilgan gap bo'ladi (`result`:
 * "Ota-onalarga natija yuboriladi"). Bosiladigan joy 44 px.
 */
export function Switch({
  label,
  checked,
  onChange,
  result,
  disabled,
  className,
}: {
  label: ReactNode;
  checked: boolean;
  onChange: (value: boolean) => void;
  result?: ReactNode;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx("flex min-h-ds-tap w-full items-center gap-3 rounded-ds-ctl text-left disabled:opacity-50", FOCUS, className)}
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-ds-base font-[550]">{label}</span>
        {result ? <span className="text-ds-sm text-ds-ink2">{result}</span> : null}
      </span>
      <span aria-hidden="true" className={cx("relative h-[26px] w-11 flex-none rounded-[13px]", checked ? "bg-ds-brand" : "bg-ds-line")}>
        <span
          className={cx(
            "absolute top-[3px] size-5 rounded-full bg-white transition-[left] motion-reduce:transition-none",
            checked ? "left-[21px]" : "left-[3px]",
          )}
        />
      </span>
    </button>
  );
}

/** Belgilash katagi (ruxsatlar jadvali, ro'yxat bilan kiritish). Ko'rinishi 22 px, bosiladigan joyi 44 px */
export function Check({
  label,
  checked,
  onChange,
  disabled,
  className,
}: {
  /** Katakning o'zi matn emas: nimani belgilayotgani ekran o'quvchisi uchun */
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx("group inline-grid size-11 place-items-center rounded-ds-ctl disabled:opacity-50", FOCUS, className)}
    >
      <span
        aria-hidden="true"
        className={cx(
          "grid size-[22px] place-items-center rounded-md border-[1.5px] text-white",
          checked ? "border-ds-brand bg-ds-brand" : "border-ds-faint bg-ds-paper",
        )}
      >
        {checked ? (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m5 12.5 4.5 4.5L19 7.5" />
          </svg>
        ) : null}
      </span>
    </button>
  );
}

/** Klaviatura tugmasi: faqat amal yonida, kompyuterda. Telefonda yashirin */
export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={cx(
        "hidden h-[22px] min-w-[22px] place-items-center rounded-md border border-b-2 border-ds-line bg-ds-paper px-1.5 font-ds text-[12px] font-semibold text-ds-ink2 lg:inline-grid",
        className,
      )}
    >
      {children}
    </kbd>
  );
}
