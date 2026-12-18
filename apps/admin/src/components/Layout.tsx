import { useQuery } from "@tanstack/react-query";
import { Menu } from "lucide-react";
import { Suspense, useCallback, useEffect, useState, type CSSProperties } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { api } from "../lib/api";
import { useFullscreenKey } from "../lib/fullscreen";
import { preloadPages } from "../lib/lazy-page";
import { loadSession, saveSession, type Session } from "../lib/session";
import { useTelegramBackButton } from "../lib/telegram";
import { ErrorBoundary } from "./ErrorBoundary";
import { FullscreenButton } from "./FullscreenButton";
import { useNav, type NavItem, type NavSection } from "./nav-groups";
import { ViewSwitch } from "./ViewSwitch";
import { LogoLoader } from "@onatili/ui/loader";
import { Count, Drawer, Logo, NavList, UserRow } from "./nav-ui";

export function Layout() {
  const { pathname } = useLocation();
  const s = loadSession()!;
  // Ega ruxsatni o'zgartirsa, yordamchi qayta kirmasdan yangi menyuni ko'radi
  const me = useQuery({ queryKey: ["me"], queryFn: api.me, refetchInterval: 60_000 });
  const permsKey = (me.data ?? s.user).permissions?.join(",") ?? "";
  // Render paytida saqlanadi: qayta o'rnatilgan sahifalar (Outlet key) yangi ruxsatni darhol o'qisin
  if (me.data && permsKey !== (s.user.permissions?.join(",") ?? "")) saveSession({ ...s, user: me.data });
  const { sections, tabs, all } = useNav();
  const [drawer, setDrawer] = useState(false);
  useEffect(() => {
    void preloadPages();
  }, []);
  const closeDrawer = useCallback(() => setDrawer(false), []);
  // Telegram «Orqaga»: ☰ panel ochiq bo'lsa uni yopadi
  useTelegramBackButton(drawer ? closeDrawer : undefined);
  useFullscreenKey();
  const title = all.find((i) => i.match.test(pathname))?.label ?? "Bugun";
  const fullBleed = pathname.startsWith("/messages");

  return (
    // --sidebar-w: sahifadagi fixed panellar (masalan, Davomat «Saqlash») yon panelga tegmasin
    <div className="min-h-screen" style={{ "--sidebar-w": "248px" } as CSSProperties}>
      <Sidebar sections={sections} user={s.user} />
      <TopBar title={title} onMenu={() => setDrawer(true)} />
      {drawer && <Drawer sections={sections} user={s.user} onClose={closeDrawer} />}
      {/* Kompyuterda to'liq ekran: tepadagi Telegram tugmalari kontentni yopmasin (telefonda buni TopBar qiladi) */}
      <div className="md:pl-[248px] md:pt-[var(--safe-top)]">
        {/* «Xabarlar» Telegram kabi butun ekranni egallaydi (chekka va pastki bo'shliqsiz) */}
        <main className={fullBleed ? "w-full min-w-0" : "mx-auto w-full min-w-0 max-w-6xl px-4 pb-28 pt-4 sm:px-8 sm:pt-8 md:pb-12"}>
          <ErrorBoundary resetKey={pathname}>
            <Suspense fallback={<LogoLoader small className="py-24" />}>
              <Outlet key={permsKey} />
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>
      <TabBar tabs={tabs} />
    </div>
  );
}

/** Kompyuter: chapda doim ochiq yon panel (yig'ilmaydi — foydalanuvchi qarori) */
function Sidebar({ sections, user }: { sections: NavSection[]; user: Session["user"] }) {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] sidebar-tone flex-col border-r border-line bg-sidebar pt-[var(--safe-top)] md:flex">
      <div className="flex h-16 shrink-0 items-center gap-2.5 px-4">
        <Logo />
        <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">Ona tili</span>
        <FullscreenButton className="h-9 w-9 shrink-0" />
      </div>
      <NavList sections={sections} />
      <div className="px-3 pb-1">
        <ViewSwitch />
      </div>
      <UserRow user={user} />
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
        <FullscreenButton className="h-11 w-11" />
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
