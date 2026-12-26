import { initials } from "@onatili/shared";
import { cx, Search, Sheet } from "@onatili/ui";
import { ChevronDown, type LucideIcon } from "lucide-react";
import type { ComponentProps, ReactNode, SelectHTMLAttributes } from "react";

// Yangi dizayndagi panel sahifalari uchun kichik boʻlaklar (packages/ui da yoʻqlari)

export const FOCUS = "outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-brand-ink";

/** Rasm yoki ism va familiyaning bosh harflari */
export function PersonAvatar({ name, photoUrl }: { name: string; photoUrl?: string | null }) {
  if (photoUrl) return <img src={photoUrl} alt="" className="size-10 flex-none rounded-full object-cover" />;
  return (
    <span aria-hidden="true" className="grid size-10 flex-none place-items-center rounded-full bg-ds-soft text-[14.5px] font-[650] text-ds-brand-ink">
      {initials(name)}
    </span>
  );
}

/** Tanlash maydoni: telefonning oʻz roʻyxati ochiladi, 16px (iPhone kattalashtirmaydi) */
export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className={cx("relative block min-w-0", className)}>
      <select
        {...rest}
        className="min-h-[48px] w-full min-w-0 appearance-none truncate rounded-ds-ctl border-[1.5px] border-ds-line bg-ds-paper py-2 pl-3.5 pr-10 text-[16px] text-ds-ink outline-none focus:border-ds-brand"
      >
        {children}
      </select>
      <ChevronDown size={18} aria-hidden="true" className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-ds-ink2" />
    </span>
  );
}

/** Qidiruv: fokus halqasi butun maydonda; juda tor ekranda koʻrsatma yozuvi sigʻsin */
export function PanelSearch({ className, ...rest }: ComponentProps<typeof Search>) {
  return (
    <Search
      {...rest}
      className={cx(
        "flex-none focus-within:shadow-[inset_0_0_0_1.5px_rgb(var(--ds-brand))] [&_input]:!outline-none [&_input]:!ring-0 [&_input]:!ring-offset-0 max-[359px]:[&_input]:placeholder:text-[13.5px]",
        className,
      )}
    />
  );
}

interface PanelSheetProps {
  title: string;
  /** Sarlavha ostidagi izoh */
  sub?: string;
  /** Sarlavha oldidagi belgi (masalan, bajarildi) */
  Icon?: LucideIcon;
  onClose: () => void;
  children: ReactNode;
}

/** Oyna sarlavhasi maketdagidek serif */
export function PanelSheet({ title, sub, Icon, onClose, children }: PanelSheetProps) {
  const head = (
    <span className="flex items-center gap-3">
      {Icon && (
        <span className="grid size-11 flex-none place-items-center rounded-full bg-ds-soft text-ds-brand-ink">
          <Icon size={22} aria-hidden="true" />
        </span>
      )}
      <span className="min-w-0 [overflow-wrap:anywhere]">
        <span className="block font-ds-serif text-[24px] font-semibold leading-[1.2] tracking-[-0.01em]">{title}</span>
        {sub && <span className="mt-0.5 block text-ds-sm font-normal text-ds-ink2">{sub}</span>}
      </span>
    </span>
  );
  return (
    <Sheet open onClose={onClose} title={head}>
      {children}
    </Sheet>
  );
}

/** «⋯» oynasidagi qator: belgi, nomi, izohi */
export function MenuRow({
  Icon,
  title,
  sub,
  danger,
  disabled,
  onClick,
}: {
  Icon: LucideIcon;
  title: string;
  sub?: string;
  danger?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <li className="border-t border-ds-line">
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        className={cx("flex min-h-[64px] w-full items-center gap-3 py-2.5 text-left disabled:opacity-50", FOCUS)}
      >
        <span
          className={cx("grid size-11 flex-none place-items-center rounded-ds-ctl", danger ? "bg-ds-pen-soft text-ds-pen" : "bg-ds-soft text-ds-brand-ink")}
        >
          <Icon size={20} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className={cx("block font-[650]", danger && "text-ds-pen")}>{title}</span>
          {sub ? <span className="block text-ds-sm text-ds-ink2">{sub}</span> : null}
        </span>
      </button>
    </li>
  );
}

/** «Yana koʻrsatish (N)» */
export function MoreButton({ left, onClick }: { left: number; onClick: () => void }) {
  if (!left) return null;
  return (
    <button type="button" onClick={onClick} className={cx("min-h-ds-btn w-full rounded-ds-card bg-ds-paper font-semibold text-ds-brand-ink", FOCUS)}>
      Yana koʻrsatish ({left})
    </button>
  );
}
