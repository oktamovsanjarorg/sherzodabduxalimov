import { BottomNav, cx } from "@onatili/ui";
import { LogoLoader } from "@onatili/ui/loader";
import { useQuery } from "@tanstack/react-query";
import { Menu } from "lucide-react";
import { Suspense, useEffect, useState, type CSSProperties } from "react";
import { Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { api } from "../../lib/api";
import { useFullscreenKey } from "../../lib/fullscreen";
import { preloadPages } from "../../lib/lazy-page";
import { R } from "../../lib/routes";
import { loadSession, saveSession, type Session } from "../../lib/session";
import { useTelegramBackButton } from "../../lib/telegram";
import { ErrorBoundary } from "../ErrorBoundary";
import { FullscreenButton } from "../FullscreenButton";
import { GreetingGate } from "../greeting/GreetingGate";
import { pageTitle, usePanelNav, type PanelLink } from "./nav";
import { Sidebar } from "./Sidebar";

/**
 * Oʻz chetini oʻzi beradigan sahifalar: yangi dizayndagi (packages/ui Page, PANEL_PAGE) va butun ekranli «Xabarlar» va «Eʼlonlar».
 * Karkas ularga chet qoʻshmaydi, aks holda boʻshliq ikki marta chiqadi. Sahifa yangi dizaynga oʻtsa, shu yerga qoʻshiladi
 * (e2e/panel-edges.spec.ts oʻlchaydi)
 */
const BARE = /^\/(davomat|baholash|maslahat|yana|xabarlar|elonlar)?(\/|$)/;

/**
 * Panel karkasi (R-08): telefonda tepada ☰ va pastda 5 tab, kompyuterda yon menyu.
 * --sidebar-w va --tabbar-h: sahifadagi fixed panellar (masalan, Davomat «Saqlash») menyuga tegmasin
 */
export function Layout() {
  const s = loadSession();
  return s ? <Shell s={s} /> : <Navigate to="/login" replace />;
}

function Shell({ s }: { s: Session }) {
  const { pathname } = useLocation();
  // Ega ruxsatni oʻzgartirsa, yordamchi qayta kirmasdan yangi menyuni koʻradi
  const me = useQuery({ queryKey: ["me"], queryFn: api.me, refetchInterval: 60_000 });
  const permsKey = (me.data ?? s.user).permissions?.join(",") ?? "";
  // Render paytida saqlanadi: qayta oʻrnatilgan sahifalar (Outlet key) yangi ruxsatni darhol oʻqisin
  if (me.data && permsKey !== (s.user.permissions?.join(",") ?? "")) saveSession({ ...s, user: me.data });
  const { tabs, side } = usePanelNav();
  useEffect(() => {
    void preloadPages();
  }, []);
  useTelegramBackButton();
  useFullscreenKey();
  const bare = BARE.test(pathname);
  const Main = bare ? "div" : "main";

  return (
    <div className="min-h-screen" style={{ "--sidebar-w": "236px", "--tabbar-h": "3.5rem" } as CSSProperties}>
      <Sidebar sections={side} user={s.user} />
      <TopBar title={pageTitle(pathname)} />
      {/* Kompyuterda toʻliq ekran: tepadagi Telegram tugmalari kontentni yopmasin (telefonda buni TopBar qiladi) */}
      <div className="md:pl-[var(--sidebar-w)] md:pt-[var(--safe-top)]">
        <Main className={bare ? "w-full min-w-0" : "mx-auto w-full min-w-0 max-w-6xl px-4 pb-28 pt-4 sm:px-8 sm:pt-8 md:pb-12"}>
          <ErrorBoundary resetKey={pathname}>
            <Suspense fallback={<LogoLoader small className="py-24" />}>
              <Outlet key={permsKey} />
            </Suspense>
          </ErrorBoundary>
        </Main>
      </div>
      <TabBar tabs={tabs} />
      <ErrorBoundary fallback={null}>
        <GreetingGate />
      </ErrorBoundary>
    </div>
  );
}

/** Telefon: tepada ☰ («Yana») va sahifa nomi (nom katta sarlavha yuqoriga surilgach chiqadi) */
function TopBar({ title }: { title: string }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 56);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  const open = pathname === R.more;
  return (
    <header className="sticky top-0 z-30 bg-ds-ground/90 pt-[var(--safe-top)] font-ds backdrop-blur-xl md:hidden">
      <div className="grid h-12 grid-cols-[48px_1fr_48px] items-center px-1">
        <button
          type="button"
          className={cx("grid size-11 place-items-center rounded-ds-ctl text-ds-brand-ink", open && "bg-ds-soft")}
          // «Yana» ochiq boʻlsa, ☰ oldingi sahifaga qaytaradi
          onClick={() => (open ? navigate(-1) : navigate(R.more))}
          aria-label="Yana"
          aria-expanded={open}
        >
          <Menu size={22} aria-hidden="true" />
        </button>
        <span className={cx("truncate text-center text-[14px] font-semibold text-ds-ink transition-opacity duration-200", !scrolled && "opacity-0")}>
          {title}
        </span>
        <FullscreenButton className="size-11" />
      </div>
    </header>
  );
}

/** Telefon: pastki menyu, eng koʻp ishlatiladigan 5 ish (ruxsat boʻlganlari) */
function TabBar({ tabs }: { tabs: PanelLink[] }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const active = tabs.find((t) => t.match.test(pathname))?.key ?? "";
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-ds-line bg-ds-paper pb-[var(--safe-bottom)] md:hidden [&>nav]:border-t-0 [&>nav]:pb-1.5">
      <BottomNav
        items={tabs.map((t) => ({
          key: t.key,
          label: t.label,
          icon: <t.Icon size={23} strokeWidth={t.key === active ? 2.2 : 1.8} aria-hidden="true" />,
          badge: t.key === active ? 0 : t.badge,
        }))}
        active={active}
        onChange={(key) => navigate(tabs.find((t) => t.key === key)?.to ?? R.today)}
      />
    </div>
  );
}
