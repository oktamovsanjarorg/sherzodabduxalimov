import { ROLE_LABELS } from "@onatili/shared";
import { ChevronDown, LogOut, X } from "lucide-react";
import { useEffect, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { can, clearSession, type Session } from "../lib/session";
import type { NavItem, NavSection } from "./nav-groups";
import { Avatar, Segmented } from "./ui";
import { ViewSwitch } from "./ViewSwitch";

const MORE_KEY = "onatili-admin-nav-more";
const readMore = () => {
  try {
    return localStorage.getItem(MORE_KEY) === "1";
  } catch {
    return false;
  }
};

export function Count({ n, className = "" }: { n?: number; className?: string }) {
  if (!n) return null;
  return (
    <span
      className={`flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-500 px-1.5 text-[11px] font-bold tabular-nums text-white ${className}`}
    >
      {n > 99 ? "99+" : n}
    </span>
  );
}

export function Logo() {
  return <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="h-8 w-8 shrink-0" />;
}

/**
 * Bo'limlar ro'yxati (yon panel va ☰ panel uchun bitta).
 * «Boshqa» (kam ishlatiladiganlar) yig'ilgan turadi; ichidagi sahifa ochiq bo'lsa o'zi ochiladi
 */
export function NavList({ sections }: { sections: NavSection[] }) {
  const { pathname } = useLocation();
  const [moreOpen, setMoreOpen] = useState(readMore);
  const toggleMore = () => {
    setMoreOpen(!moreOpen);
    try {
      localStorage.setItem(MORE_KEY, moreOpen ? "0" : "1");
    } catch {
      /* maxfiy rejim */
    }
  };
  return (
    <nav className="no-scrollbar flex-1 space-y-5 overflow-y-auto px-3 pb-4">
      {sections.map((s, i) => {
        const active = s.items.some((it) => it.match.test(pathname));
        const open = !s.collapsible || moreOpen || active;
        return (
          <div key={i}>
            {s.title && !s.collapsible && <p className="mb-1 px-3 text-[12px] font-semibold text-ink-4">{s.title}</p>}
            {s.title && s.collapsible && (
              <button
                type="button"
                onClick={toggleMore}
                aria-expanded={open}
                className="mb-1 flex h-8 w-full items-center gap-1 rounded-lg px-3 text-left text-[12px] font-semibold text-ink-4 hover:text-ink-2"
              >
                {s.title}
                <ChevronDown size={14} className={`transition-transform ${open ? "" : "-rotate-90"}`} />
              </button>
            )}
            {open && (
              <ul className="space-y-0.5">
                {s.items.map((it) => (
                  <li key={it.to}>
                    <Item it={it} active={it.match.test(pathname)} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </nav>
  );
}

function Item({ it, active }: { it: NavItem; active: boolean }) {
  return (
    <NavLink
      to={it.to}
      className={`flex h-10 items-center gap-3 rounded-xl px-3 text-[15px] transition md:h-9 md:text-[14px] ${
        active ? "bg-surface-3 font-semibold text-ink" : "font-medium text-ink-2 hover:bg-surface-3/70 hover:text-ink"
      }`}
    >
      <it.Icon size={19} strokeWidth={active ? 2.2 : 1.8} className={active ? "text-brand" : "text-ink-3"} />
      <span className="min-w-0 flex-1 truncate">{it.label}</span>
      <Count n={it.badge} />
    </NavLink>
  );
}

function useLogout() {
  const navigate = useNavigate();
  return () => (clearSession(), navigate("/login"));
}

/** Yon panel pastidagi foydalanuvchi qatori: ko'rinish va chiqish */
export function UserRow({ user }: { user: Session["user"] }) {
  const logout = useLogout();
  const name = [user.firstName, user.lastName].filter(Boolean).join(" ");
  return (
    <div className="flex items-center gap-2.5 border-t border-line px-4 py-3">
      <Avatar name={name} size={34} />
      <div className="min-w-0 flex-1 leading-tight">
        <p className="truncate text-[13px] font-semibold">{name}</p>
        <p className="text-[12px] text-ink-4">{ROLE_LABELS[user.role]}</p>
      </div>
      <button className="btn-ghost h-8 w-8 rounded-lg p-0 text-ink-3" onClick={logout} title="Chiqish (qayta kirish: botga /admin)" aria-label="Chiqish">
        <LogOut size={16} />
      </button>
    </div>
  );
}

/** Telefon: ☰ bosilganda chapdan chiqadigan to'liq menyu */
export function Drawer({ sections, user, onClose }: { sections: NavSection[]; user: Session["user"]; onClose: () => void }) {
  const { pathname } = useLocation();
  const logout = useLogout();
  const [start] = useState(pathname);
  // Bo'lim tanlansa panel yopiladi
  useEffect(() => {
    if (pathname !== start) onClose();
  }, [pathname, start, onClose]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => (window.removeEventListener("keydown", onKey), void (document.body.style.overflow = prev));
  }, [onClose]);
  const name = [user.firstName, user.lastName].filter(Boolean).join(" ");
  return (
    <div className="fixed inset-0 z-50 md:hidden">
      <div className="absolute inset-0 animate-fade-in bg-black/40" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Menyu"
        className="absolute inset-y-0 left-0 flex w-[84%] max-w-[320px] sidebar-tone animate-drawer-in flex-col bg-sidebar shadow-sheet"
        style={{ paddingTop: "var(--safe-top)", paddingBottom: "var(--safe-bottom)" }}
      >
        <div className="flex h-14 items-center gap-3 px-4">
          <Logo />
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate text-[15px] font-semibold">{name}</span>
            <span className="block text-[12px] text-ink-4">{ROLE_LABELS[user.role]}</span>
          </span>
          <button className="grid h-9 w-9 place-items-center rounded-full text-ink-3 hover:bg-surface-3" onClick={onClose} aria-label="Yopish">
            <X size={20} />
          </button>
        </div>
        <NavList sections={sections} />
        <div className="flex items-center border-t border-line px-3 py-1.5">
          <ViewSwitch />
          <button
            className="ml-auto flex h-9 items-center gap-1 whitespace-nowrap rounded-lg px-1.5 text-[13px] font-medium text-red-700 hover:bg-red-50"
            onClick={logout}
          >
            <LogOut size={16} /> Chiqish
          </button>
        </div>
      </div>
    </div>
  );
}

/** Telefon: «Baholash» tabida Esselar va Offline testlar orasida almashish (kompyuterda ikkalasi yon panelda) */
export function GradeSwitch({ current }: { current: "essays" | "external" }) {
  const navigate = useNavigate();
  if (!can("ESSAYS") || !can("EXTERNAL")) return null;
  return (
    <Segmented
      className="mb-4 md:hidden"
      value={current}
      onChange={(v) => navigate(`/${v}`)}
      options={
        [
          ["essays", "Esselar"],
          ["external", "Offline testlar"],
        ] as const
      }
    />
  );
}
