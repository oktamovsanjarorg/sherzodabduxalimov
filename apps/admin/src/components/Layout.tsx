import { ROLE_LABELS } from "@onatili/shared";
import { useQuery } from "@tanstack/react-query";
import { LogOut } from "lucide-react";
import { useEffect, useRef } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import { clearSession, loadSession, saveSession, type Session } from "../lib/session";
import { useTelegramBackButton } from "../lib/telegram";
import { useNavGroups, type NavGroup } from "./nav-groups";
import { Avatar } from "./ui";
import { ThemeCycleButton } from "./ThemeSwitch";

export { useNavGroups } from "./nav-groups";

function Count({ n, className = "" }: { n?: number; className?: string }) {
  if (!n) return null;
  return (
    <span
      className={`flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-500 px-1 text-[11px] font-bold tabular-nums text-white ${className}`}
    >
      {n > 99 ? "99+" : n}
    </span>
  );
}

export function Layout() {
  const { pathname } = useLocation();
  const s = loadSession()!;
  // Ega ruxsatni o'zgartirsa, yordamchi qayta kirmasdan yangi menyuni ko'radi
  const me = useQuery({ queryKey: ["me"], queryFn: api.me, refetchInterval: 60_000 });
  const permsKey = (me.data ?? s.user).permissions?.join(",") ?? "";
  // Render paytida saqlanadi: qayta o'rnatilgan sahifalar (Outlet key) yangi ruxsatni darhol o'qisin
  if (me.data && permsKey !== (s.user.permissions?.join(",") ?? "")) saveSession({ ...s, user: me.data });
  const groups = useNavGroups();
  useTelegramBackButton();
  const current = groups.find((g) => g.match.test(pathname)) ?? groups[0];

  return (
    <div className="min-h-screen">
      <Sidebar groups={groups} user={s.user} />
      <MobileHeader current={current} />
      <div className="md:pl-[264px]">
        <main className="mx-auto w-full min-w-0 max-w-6xl px-4 pb-32 pt-4 sm:px-8 sm:pt-9 md:pb-12">
          {/* Bo'lim almashganda yumshoq paydo bo'lish (query parametrlari o'zgarsa qayta o'ynamaydi) */}
          <div key={pathname} className="animate-fade-up">
            <Outlet key={permsKey} />
          </div>
        </main>
      </div>
      <TabBar groups={groups} />
    </div>
  );
}

/** Kompyuter: chap tomonda yorug' sidebar, barcha bo'limlar ikonkasi bilan ochiq */
function Sidebar({ groups, user }: { groups: NavGroup[]; user: Session["user"] }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const name = [user.firstName, user.lastName].filter(Boolean).join(" ");
  const logout = () => (clearSession(), navigate("/login"));
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[264px] flex-col border-r border-line bg-surface/70 backdrop-blur-xl md:flex">
      <div className="flex h-[72px] items-center gap-3 px-5">
        <span className="grid h-9 w-9 place-items-center rounded-[11px] bg-navy shadow-[inset_0_1px_0_rgb(255_255_255/0.12)]">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="h-6 w-6" />
        </span>
        <span className="leading-tight">
          <span className="block font-display text-[16px] font-medium tracking-tight">Ona tili</span>
          <span className="block text-[12px] font-medium text-ink-4">Boshqaruv paneli</span>
        </span>
      </div>
      <nav className="no-scrollbar flex-1 space-y-5 overflow-y-auto px-3 pb-4 pt-1">
        {groups
          .filter((g) => !g.sidebarIn && !g.mobileOnly)
          .map((g) => {
            const items = g.sub ?? [{ to: g.to, label: g.label, match: g.match, badge: g.badge, Icon: g.Icon }];
            return (
              <div key={g.to}>
                {g.sub && <p className="mb-1 px-3 text-[12px] font-semibold text-ink-4">{g.label}</p>}
                <ul className="space-y-px">
                  {items.map((t) => {
                    const active = t.match.test(pathname);
                    const Icon = t.Icon ?? g.Icon;
                    return (
                      <li key={t.to}>
                        <NavLink
                          to={t.to}
                          className={`group flex h-9 items-center gap-3 rounded-[10px] px-3 text-[14px] transition duration-150 active:scale-[0.98] ${
                            active ? "bg-brand/10 font-semibold text-brand" : "font-medium text-ink-2 hover:bg-ink/[0.05] hover:text-ink"
                          }`}
                        >
                          <Icon size={18} strokeWidth={active ? 2.3 : 1.9} className={active ? "text-brand" : "text-ink-3 group-hover:text-ink-2"} />
                          <span className="min-w-0 flex-1 truncate">{t.label}</span>
                          <Count n={t.badge} />
                        </NavLink>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
      </nav>
      <div className="m-3 flex items-center gap-2.5 rounded-2xl bg-surface p-2.5 shadow-card">
        <Avatar name={name} size={36} />
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-[13px] font-semibold">{name}</p>
          <p className="text-[12px] text-ink-4">{ROLE_LABELS[user.role]}</p>
        </div>
        <ThemeCycleButton />
        <button className="btn-ghost h-8 w-8 rounded-lg p-0 text-ink-3" onClick={logout} title="Chiqish (qayta kirish: botga /admin)" aria-label="Chiqish">
          <LogOut size={16} />
        </button>
      </div>
    </aside>
  );
}

/** Telefon/planshet: tepada shaffof panel, ichida joriy guruh bo'limlari (iOS segment uslubida) */
function MobileHeader({ current }: { current: NavGroup }) {
  const { pathname } = useLocation();
  const tabs = useRef<HTMLDivElement>(null);
  // Faol bo'lim tugmasi ko'rinib tursin (Korzinka, Zaxira kabi oxirgilari ekran chetida qolmasin)
  useEffect(() => {
    tabs.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [pathname]);
  const chips = pathname !== "/more" && current.sub && current.sub.length > 1 ? current.sub : undefined;
  return (
    <header className="glass sticky top-0 z-30 border-b border-line/70 md:hidden" style={{ paddingTop: "var(--safe-top)" }}>
      {chips ? (
        <div ref={tabs} className="no-scrollbar flex gap-1 overflow-x-auto px-4 py-2">
          {chips.map((t) => {
            const active = t.match.test(pathname);
            return (
              <NavLink
                key={t.to}
                to={t.to}
                aria-current={active ? "page" : undefined}
                className={`flex h-9 shrink-0 items-center gap-1.5 rounded-full px-4 text-[15px] transition duration-150 active:scale-95 ${
                  active ? "bg-ink font-semibold text-page shadow-sm" : "font-medium text-ink-2"
                }`}
              >
                {t.label}
                <Count n={t.badge} />
              </NavLink>
            );
          })}
        </div>
      ) : (
        <div className="flex h-[52px] items-center justify-center">
          <span className="text-[17px] font-semibold">{current.label}</span>
        </div>
      )}
    </header>
  );
}

/** Telefon/planshet: pastki menyu (shaffof, ikonka + yozuv) */
function TabBar({ groups }: { groups: NavGroup[] }) {
  const { pathname } = useLocation();
  return (
    <nav className="glass fixed inset-x-0 bottom-0 z-30 border-t border-line/70 md:hidden" style={{ paddingBottom: "var(--safe-bottom)" }}>
      <ul className="grid" style={{ gridTemplateColumns: `repeat(${groups.length}, minmax(0, 1fr))` }}>
        {groups.map((g) => {
          const active = g.match.test(pathname);
          return (
            <li key={g.to}>
              <NavLink
                to={g.to}
                className={`flex h-[58px] flex-col items-center justify-center gap-[3px] text-[10.5px] font-semibold tracking-[-0.01em] transition active:scale-95 ${active ? "text-brand" : "text-ink-4"}`}
              >
                <span className="relative">
                  <g.Icon size={24} strokeWidth={active ? 2.2 : 1.8} />
                  <Count n={g.badge} className="absolute -right-2.5 -top-1 ring-2 ring-page" />
                </span>
                {g.label}
              </NavLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
