import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";
import { cx, FOCUS } from "./cx";
import { useSurface } from "./surface";

type Variant = "primary" | "sec" | "danger";
interface Own {
  variant?: Variant;
  size?: "md" | "sm";
  /** Butun eniga */
  full?: boolean;
  children: ReactNode;
}
type AsButton = Own & ButtonHTMLAttributes<HTMLButtonElement> & { href?: undefined };
type AsLink = Own & AnchorHTMLAttributes<HTMLAnchorElement> & { href: string };

const TONE: Record<Variant, string> = {
  primary: "bg-ds-brand text-white",
  sec: "bg-ds-soft text-ds-brand-ink",
  danger: "bg-ds-pen-soft text-ds-pen",
};
/** Toʻq yashil blok ichida: oq tugma, ikkinchisi shaffof oq */
const ON_DEEP: Record<Variant, string> = {
  primary: "bg-white text-ds-deep",
  sec: "bg-white/[0.14] text-white",
  danger: "bg-white/[0.14] text-white",
};

/** Tugma. Matni nima boʻlishini aytadi: «Saqlash va 39 ota-onaga yuborish». `href` berilsa havola boʻladi */
export function Button(props: AsButton | AsLink) {
  const { variant = "primary", size = "md", full, className, children, ...rest } = props;
  const deep = useSurface() === "deep";
  const cls = cx(
    "items-center justify-center gap-2 whitespace-nowrap rounded-ds-ctl font-semibold transition-opacity active:opacity-80 disabled:opacity-45",
    full ? "flex w-full" : "inline-flex flex-none",
    size === "sm" ? "min-h-[40px] px-3.5 text-[14px]" : "min-h-ds-btn px-[18px]",
    (deep ? ON_DEEP : TONE)[variant],
    FOCUS,
    className,
  );
  if (rest.href !== undefined) {
    return (
      <a {...(rest as AnchorHTMLAttributes<HTMLAnchorElement>)} className={cls}>
        {children}
      </a>
    );
  }
  return (
    <button type="button" {...(rest as ButtonHTMLAttributes<HTMLButtonElement>)} className={cls}>
      {children}
    </button>
  );
}

/** Belgili tugma, 44px. `label` ekran oʻquvchisi uchun majburiy */
export function IconButton({ label, fill, className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; fill?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      {...rest}
      className={cx("relative grid size-11 flex-none place-items-center rounded-ds-ctl text-ds-brand-ink", fill && "bg-ds-soft", FOCUS, className)}
    >
      {children}
    </button>
  );
}

/** Matn ichidagi havola */
export function TextLink({ className, children, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <a {...rest} className={cx("text-[14px] font-semibold text-ds-brand-ink", FOCUS, className)}>
      {children}
    </a>
  );
}
