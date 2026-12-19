import { cx, Dot } from "@onatili/ui";
import { ROLE_LABELS } from "@onatili/shared";
import { LogOut } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { clearSession, type Session } from "../../lib/session";
import { FullscreenButton } from "../FullscreenButton";
import type { PanelLink, SideSection } from "./nav";

const FOCUS = "outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-deep";

function Item({ it, on }: { it: PanelLink; on: boolean }) {
  return (
    <Link
      to={it.to}
      aria-current={on ? "page" : undefined}
      className={cx(
        "flex h-10 items-center gap-2.5 rounded-[10px] px-2.5 text-[14.5px]",
        on ? "bg-ds-paper font-[650] text-ds-ink" : "font-[550] text-ds-side-ink hover:bg-ds-paper/45",
        FOCUS,
      )}
    >
      <it.Icon size={20} strokeWidth={1.9} aria-hidden="true" className="flex-none" />
      <span className="min-w-0 flex-1 truncate">{it.label}</span>
      {it.badge ? <Dot count={it.badge} /> : null}
    </Link>
  );
}

/** Kompyuter: chapda doim ochiq yon menyu (panel-02). Yigʻilmaydi */
export function Sidebar({ sections, user }: { sections: SideSection[]; user: Session["user"] }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const name = [user.firstName, user.lastName].filter(Boolean).join(" ");
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[var(--sidebar-w)] flex-col bg-ds-side pt-[var(--safe-top)] font-ds text-ds-side-ink md:flex">
      <div className="flex items-center gap-2.5 px-[18px] pb-3.5 pt-4 font-[650]">
        <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="size-8 flex-none" />
        <span className="min-w-0 flex-1 truncate text-ds-ink">Ona tili</span>
        <FullscreenButton className="size-9 flex-none" />
      </div>
      <nav aria-label="Asosiy menyu" className="no-scrollbar flex flex-1 flex-col gap-0.5 overflow-y-auto px-2.5 pb-4">
        {sections.map((s, i) => (
          <div key={i} className="flex flex-col gap-0.5">
            {s.title ? <p className="px-2.5 pb-1 pt-3.5 text-ds-xs font-semibold">{s.title}</p> : null}
            {s.items.map((it) => (
              <Item key={it.key} it={it} on={it.match.test(pathname)} />
            ))}
          </div>
        ))}
      </nav>
      <div className="flex items-center gap-2.5 border-t border-ds-side-ink/15 px-[18px] py-3">
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-ds-sm font-semibold text-ds-ink">{name}</p>
          <p className="text-ds-xs">{ROLE_LABELS[user.role]}</p>
        </div>
        <button
          type="button"
          className={cx("grid size-9 flex-none place-items-center rounded-[10px] hover:bg-ds-paper/45", FOCUS)}
          onClick={() => (clearSession(), navigate("/login"))}
          title="Chiqish (qayta kirish: botga /admin)"
          aria-label="Chiqish"
        >
          <LogOut size={17} aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
