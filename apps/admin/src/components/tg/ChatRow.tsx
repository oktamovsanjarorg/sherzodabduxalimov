import { cx } from "@onatili/ui";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";

/** Roʻyxatdagi bitta qator: ism, yonida kim ekani, oxirgi xabar va vaqti */
export function ChatRow({
  to,
  avatar,
  name,
  note,
  who,
  text,
  time,
  badge,
  active,
}: {
  to: string;
  avatar: ReactNode;
  name: string;
  note?: string | null;
  /** «Siz: » */
  who?: string;
  text: string;
  time?: string;
  badge?: ReactNode;
  active?: boolean;
}) {
  return (
    <Link
      to={to}
      aria-current={active ? "page" : undefined}
      className={cx(
        "flex items-stretch gap-3 pl-3.5 outline-none focus-visible:shadow-[inset_0_0_0_2px_rgb(var(--ds-brand))]",
        active ? "lg:bg-ds-soft" : "active:bg-ds-soft lg:hover:bg-ds-mute",
      )}
    >
      <span className="flex items-center py-2">{avatar}</span>
      <span className="flex min-w-0 flex-1 flex-col justify-center gap-0.5 border-b border-ds-line py-2 pr-3.5">
        <span className="flex min-w-0 items-baseline gap-2">
          <span className="min-w-0 max-w-[75%] flex-none truncate text-[16px] font-[550]">{name}</span>
          <span className="min-w-0 flex-1 truncate text-[13px] text-ds-ink2">{note}</span>
          <span className="flex-none text-[13px] text-ds-ink2">{time}</span>
        </span>
        <span className="flex min-h-[22px] min-w-0 items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-[15px] text-ds-ink2">
            {who && <span className="text-ds-brand-ink">{who} </span>}
            {text}
          </span>
          {badge}
        </span>
      </span>
    </Link>
  );
}

/** Oʻqilmaganlar soni */
export const CountBadge = ({ n }: { n: number }) => (
  <span className="grid h-[22px] min-w-[22px] flex-none place-items-center rounded-full bg-ds-brand px-1.5 text-[12.5px] font-semibold text-white">{n}</span>
);
