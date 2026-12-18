import { useId, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";
import { cx } from "./cx";
import { useSurface } from "./surface";

const INPUT =
  "w-full rounded-ds-ctl border-[1.5px] border-ds-line bg-ds-paper px-3.5 py-3 text-[16px] text-ds-ink outline-none placeholder:text-ds-faint focus:border-ds-brand";

/** Maydon: nom, ichida `Input` yoki `Textarea`, ostida izoh yoki xato. 16px: iPhone yozganda kattalashtirmaydi */
export function Field({ label, hint, error, children }: { label: ReactNode; hint?: ReactNode; error?: ReactNode; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-ds-sm font-semibold text-ds-ink2">{label}</span>
      {children}
      {error ? (
        <span role="alert" className="text-ds-sm text-ds-pen">
          {error}
        </span>
      ) : hint ? (
        <span className="text-ds-sm text-ds-ink2">{hint}</span>
      ) : null}
    </label>
  );
}

export function Input({ className, invalid, ...rest }: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  return <input {...rest} aria-invalid={invalid || undefined} className={cx(INPUT, "min-h-[48px]", invalid && "border-ds-pen", className)} />;
}

export function Textarea({ className, invalid, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }) {
  return (
    <textarea rows={3} {...rest} aria-invalid={invalid || undefined} className={cx(INPUT, "min-h-[84px] resize-none", invalid && "border-ds-pen", className)} />
  );
}

/** Qidiruv qatori, 44px. Karta ichida foni ochroq yashil */
export function Search({ label, className, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const id = useId();
  const onPaper = useSurface() === "paper";
  return (
    <div
      className={cx(
        "flex h-11 items-center gap-2 rounded-ds-ctl px-3 text-ds-faint focus-within:text-ds-brand-ink",
        onPaper ? "bg-ds-soft" : "bg-ds-paper",
        className,
      )}
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        aria-hidden="true"
        className="flex-none"
      >
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </svg>
      <input
        id={id}
        type="search"
        aria-label={label}
        placeholder={label}
        {...rest}
        className="h-full min-w-0 flex-1 bg-transparent text-[16px] text-ds-ink outline-none placeholder:text-ds-faint [&::-webkit-search-cancel-button]:hidden"
      />
    </div>
  );
}
