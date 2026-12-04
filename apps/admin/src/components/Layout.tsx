import { useQuery } from "@tanstack/react-query";
import { Menu, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { api } from "../lib/api";
import { loadSession, saveSession, type Session } from "../lib/session";
import { useTelegramBackButton } from "../lib/telegram";
import { useNav, type NavItem, type NavSection } from "./nav-groups";
import { Count, Drawer, Logo, NavList, UserRow } from "./nav-ui";

const RAIL_KEY = "onatili-admin-sidebar";
/** Yon panel holati: saqlangan tanlov, bo'lmasa planshet kengligida yig'iq */
function readRail() {
  try {
    const v = localStorage.getItem(RAIL_KEY);
    if (v === "rail" || v === "full") return v === "rail";
  } catch {
    /* maxfiy rejim */
  }
  return typeof window !== "undefined" && window.innerWidth < 1280;
}

export function Layout() {
  const { pathname } = useLocation();
  const s = loadSession()!;
  // Ega ruxsatni o'zgartirsa, yordamchi qayta kirmasdan yangi menyuni ko'radi
  const me = useQuery({ queryKey: ["me"], queryFn: api.me, refetchInterval: 60_000 });
  const permsKey = (me.data ?? s.user).permissions?.join(",") ?? "";
  // Render paytida saqlanadi: qayta o'rnatilgan sahifalar (Outlet key) yangi ruxsatni darhol o'qisin
  if (me.data && permsKey !== (s.user.permissions?.join(",") ?? "")) saveSession({ ...s, user: me.data });
  const { sections, tabs, all } = useNav();
  const [rail, setRail] = useState(readRail);
  const [drawer, setDrawer] = useState(false);
  const closeDrawer = useCallback(() => setDrawer(false), []);
  // Telegram «Orqaga»: ☰ panel ochiq bo'lsa uni yopadi
  useTelegramBackButton(drawer ? closeDrawer : undefined);
  const toggleRail = () => {
    setRail(!rail);
    try {
      localStorage.setItem(RAIL_KEY, rail ? "full" : "rail");
    } catch {
      /* maxfiy rejim */
    }
  };
  const title = all.find((i) => i.match.test(pathname))?.label ?? "Bugun";

  return (
    // --sidebar-w: sahifadagi fixed panellar (masalan, Davomat «Saqlash») yon panelga tegmasin
    <div className="min-h-screen" style={{ "--sidebar-w": rail ? "72px" : "248px" } as CSSProperties}>
      <Sidebar sections={sections} user={s.user} rail={rail} onToggle={toggleRail} />
      <TopBar title={title} onMenu={() => setDrawer(true)} />
      {drawer && <Drawer sections={sections} user={s.user} onClose={closeDrawer} />}
      <div className={`transition-[padding] duration-200 ${rail ? "md:pl-[72px]" : "md:pl-[248px]"}`}>
        <main className="mx-auto w-full min-w-0 max-w-6xl px-4 pb-28 pt-4 sm:px-8 sm:pt-8 md:pb-12">
          <Outlet key={permsKey} />
        </main>
      </div>
      <TabBar tabs={tabs} />
    </div>
  );
}

/** Kompyuter: chapda yon panel. ☰ (logotip yonida) to'liq va faqat ikonkali holat orasida almashtiradi */
function Sidebar({ sections, user, rail, onToggle }: { sections: NavSection[]; user: Session["user"]; rail: boolean; onToggle: () => void }) {
  const Toggle = rail ? PanelLeftOpen : PanelLeftClose;
  return (
    <aside
      className={`fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-line bg-surface transition-[width] duration-200 md:flex ${rail ? "w-[72px]" : "w-[248px]"}`}
    >
      <div className={`flex h-16 shrink-0 items-center ${rail ? "justify-center" : "gap-2.5 pl-4 pr-2"}`}>
        {!rail && (
          <>
            <Logo />
            <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">Ona tili</span>
          </>
        )}
        <button
          className="grid h-9 w-9 place-items-center rounded-xl text-ink-3 transition hover:bg-surface-3 hover:text-ink"
          onClick={onToggle}
          title={rail ? "Menyuni yoyish" : "Menyuni yig'ish"}
          aria-label={rail ? "Menyuni yoyish" : "Menyuni yig'ish"}
        >
          <Toggle size={19} />
        </button>
      </div>
      <NavList sections={sections} rail={rail} onExpand={onToggle} />
      <UserRow user={user} rail={rail} />
    </aside>
  );
}

/** Telefon: tepada ☰ va sahifa nomi (nom katta sarlavha yuqoriga surilgach chiqadi — iOS uslubi) */
function TopBar({ title, onMenu }: { title: string; onMenu: () => void }) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 56);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <header className="glass sticky top-0 z-30 border-b border-line md:hidden" style={{ paddingTop: "var(--safe-top)" }}>
      <div className="grid h-12 grid-cols-[48px_1fr_48px] items-center px-1">
        <button className="grid h-11 w-11 place-items-center rounded-xl text-ink-2 active:bg-surface-3" onClick={onMenu} aria-label="Menyu">
          <Menu size={22} />
        </button>
        <span className={`truncate text-center text-[17px] font-semibold transition-opacity duration-200 ${scrolled ? "opacity-100" : "opacity-0"}`}>
          {title}
        </span>
        <span />
      </div>
    </header>
  );
}

/** Telefon: pastki menyu — eng ko'p ishlatiladigan 4 ish */
function TabBar({ tabs }: { tabs: NavItem[] }) {
  const { pathname } = useLocation();
  if (!tabs.length) return null;
  return (
    <nav className="glass fixed inset-x-0 bottom-0 z-30 border-t border-line md:hidden" style={{ paddingBottom: "var(--safe-bottom)" }}>
      <ul className="grid" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
        {tabs.map((t) => {
          const active = t.match.test(pathname);
          return (
            <li key={t.to}>
              <NavLink
                to={t.to}
                className={`flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${active ? "text-brand" : "text-ink-4"}`}
              >
                <span className="relative">
                  <t.Icon size={23} strokeWidth={active ? 2.2 : 1.8} />
                  <Count n={t.badge} className="absolute -right-3 -top-1.5 ring-2 ring-page" />
                </span>
                {t.label}
              </NavLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
