import { ROLE_LABELS } from "@onatili/shared";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, ClipboardCheck, GraduationCap, Home, LogOut, MoreHorizontal, type LucideIcon } from "lucide-react";
import { useEffect, useRef } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import { useDismissed, useReconcileDismissed } from "../lib/dismiss";
import { COUNT_KEYS, todoCounts } from "../lib/todo";
import { can, clearSession, isOwner, loadSession, saveSession } from "../lib/session";
import { useTelegramBackButton } from "../lib/telegram";
import { ThemeCycleButton } from "./ThemeSwitch";

interface NavGroup {
  to: string;
  label: string;
  Icon: LucideIcon;
  /** Shu guruhga tegishli sahifalar */
  match: RegExp;
  /** Guruh ichidagi bo'limlar (yuqorida almashtirgich sifatida chiqadi) */
  sub?: { to: string; label: string; match: RegExp; badge?: number }[];
  badge?: number;
  /** Kompyuter sidebar'ida shu guruh ichida ko'rsatiladi (telefonda pastki tugma alohida) */
  sidebarIn?: string;
  /** Faqat telefonda (pastki menyuda) */
  mobileOnly?: boolean;
}

type Sub = NonNullable<NavGroup["sub"]>[number];
/** Ruxsat bo'lsagina bo'lim chiqadi */
const only = (ok: boolean, item: Sub): Sub[] => (ok ? [item] : []);

export function useNavGroups(): NavGroup[] {
  const owner = isOwner();
  // Kutayotgan ota-ona so'rovlari soni: navigatsiya tugmasida ko'rsatiladi
  const dash = useQuery({ queryKey: ["dashboard"], queryFn: api.dashboard, refetchInterval: 30_000 });
  // Bosh sahifada yashirilgan xabar menyuda ham raqam bilan chiqmaydi (yangi ish qo'shilsa qaytadi)
  const { hidden } = useDismissed();
  useReconcileDismissed(dash.data && todoCounts(dash.data), (k) => COUNT_KEYS.has(k));
  const shown = (key: string, n?: number) => (n && !hidden(key, n) ? n : 0);
  const essays = can("ESSAYS") ? shown("essays", dash.data?.pendingEssays) : 0;
  const people = (can("STUDENTS") ? shown("newStudents", dash.data?.newStudents) : 0) + (can("PARENTS") ? shown("parents", dash.data?.pendingParents) : 0);
  const payments = can("PAYMENTS") ? shown("payments", dash.data?.pendingPayments) : 0;
  // Pul va boshqaruv: ruxsatga qarab; xodimlar va zaxira faqat egada
  const admin = [
    ...only(can("PAYMENTS"), { to: "/payments", label: "To'lovlar", match: /^\/payments/, badge: payments || undefined }),
    ...only(can("BILLING"), { to: "/billing", label: "Tariflar", match: /^\/billing/ }),
    ...only(owner, { to: "/staff", label: "Xodimlar", match: /^\/staff/ }),
    ...only(can("TRASH"), { to: "/trash", label: "Korzinka", match: /^\/trash/ }),
    ...only(owner, { to: "/backups", label: "Zaxira", match: /^\/backups/ }),
  ];
  const groups: NavGroup[] = [
    {
      to: "/",
      label: "Asosiy",
      Icon: Home,
      match: /^\/($|stats|advisor)/,
      sub: [
        { to: "/", label: "Bugun", match: /^\/$/ },
        ...only(can("STATS"), { to: "/advisor", label: "Yordamchi", match: /^\/advisor/ }),
        ...only(can("STATS"), { to: "/stats", label: "Statistika", match: /^\/stats/ }),
      ],
    },
    {
      to: "/content",
      label: "Kontent",
      Icon: BookOpen,
      // Ish tartibi bo'yicha: darslar → ularga testlar → testlar uchun savollar banki
      match: /^\/(content|lessons|questions|tests)/,
      sub: can("CONTENT")
        ? [
            { to: "/content", label: "Darslar", match: /^\/(content|lessons)/ },
            { to: "/tests", label: "Testlar", match: /^\/tests/ },
            { to: "/questions", label: "Savollar banki", match: /^\/questions/ },
          ]
        : [],
    },
    {
      // O'quvchi ishini baholash: tekshiriladigan esselar va qog'ozda o'tkazilgan test natijalari
      to: can("ESSAYS") ? "/essays" : "/external",
      label: "Baholash",
      Icon: ClipboardCheck,
      match: /^\/(essays|external)/,
      badge: essays || undefined,
      sub: [
        ...only(can("ESSAYS"), { to: "/essays", label: "Esselar", match: /^\/essays/, badge: essays || undefined }),
        ...only(can("EXTERNAL"), { to: "/external", label: "Offline testlar", match: /^\/external/ }),
      ],
    },
    {
      to: can("STUDENTS") ? "/students" : can("GROUPS") ? "/attendance" : "/announcements",
      label: "O'quvchilar",
      Icon: GraduationCap,
      match: /^\/(students|attendance|parents|announcements)/,
      // Yangi kelganlar va ota-ona so'rovlari O'quvchilar sahifasining tepasida ko'rib chiqiladi
      badge: people || undefined,
      sub: [
        ...only(can("STUDENTS"), { to: "/students", label: "O'quvchilar", match: /^\/(students|parents)/, badge: people || undefined }),
        ...only(can("GROUPS"), { to: "/attendance", label: "Davomat", match: /^\/attendance/ }),
        ...only(can("ANNOUNCE"), { to: "/announcements", label: "E'lonlar", match: /^\/announcements/ }),
      ],
    },
    // Telefonda «Ko'proq»: bo'limlar ro'yxati va chiqish
    admin.length
      ? {
          to: "/more",
          label: "Ko'proq",
          Icon: MoreHorizontal,
          match: /^\/(more|staff|payments|billing|trash|backups)/,
          badge: payments || undefined,
          sub: admin,
        }
      : { to: "/more", label: "Ko'proq", Icon: MoreHorizontal, match: /^\/more/, mobileOnly: true },
  ];
  // Ruxsat berilmagan guruhlar menyudan butunlay yo'qoladi
  return groups.filter((g) => !g.sub || g.sub.length > 0);
}

function Badge({ n }: { n?: number }) {
  if (!n) return null;
  return (
    <span className="absolute -right-2 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-extrabold text-white ring-2 ring-surface">
      {n > 99 ? "99+" : n}
    </span>
  );
}

export function Layout() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const logout = () => {
    clearSession();
    navigate("/login");
  };
  const s = loadSession()!;
  // Ega ruxsatni o'zgartirsa, yordamchi qayta kirmasdan yangi menyuni ko'radi
  const me = useQuery({ queryKey: ["me"], queryFn: api.me, refetchInterval: 60_000 });
  const permsKey = (me.data ?? s.user).permissions?.join(",") ?? "";
  // Render paytida saqlanadi: qayta o'rnatilgan sahifalar (Outlet key) yangi ruxsatni darhol o'qisin
  if (me.data && permsKey !== (s.user.permissions?.join(",") ?? "")) saveSession({ ...s, user: me.data });
  const groups = useNavGroups();
  useTelegramBackButton();
  const current = groups.find((g) => g.match.test(pathname)) ?? groups[0];
  // Telefonda faol bo'lim tugmasi ko'rinib tursin (Korzinka, Zaxira kabi oxirgilari ekran chetida qolmasin)
  const tabs = useRef<HTMLDivElement>(null);
  useEffect(() => {
    tabs.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [pathname]);
  const chips = pathname !== "/more" ? current.sub : undefined;

  return (
    <div className="min-h-screen">
      {/* Kompyuter: chap tomonda sidebar, barcha bo'limlar ochiq */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-navy text-mist md:flex">
        <div className="flex h-16 items-center gap-3 px-5">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="h-8 w-8" />
          <span className="font-display text-[15px] font-medium tracking-tight text-white">Ona tili</span>
        </div>
        <nav className="flex-1 space-y-4 overflow-y-auto px-3 pb-4">
          {groups
            .filter((g) => !g.sidebarIn && !g.mobileOnly)
            .map((g) => {
              const extra = groups.filter((x) => x.sidebarIn === g.to).map((x) => ({ to: x.to, label: x.label, match: x.match, badge: x.badge }));
              const items = [...(g.sub ?? [{ to: g.to, label: g.label, match: g.match, badge: g.badge }]), ...extra];
              return (
                <div key={g.to}>
                  {g.sub && (
                    <p className="mb-1 flex items-center gap-2 px-3 text-[11px] font-bold uppercase tracking-[0.14em] text-gold-hi/80">
                      <g.Icon size={13} /> {g.label}
                    </p>
                  )}
                  <ul className="space-y-0.5">
                    {items.map((t) => {
                      const active = t.match.test(pathname);
                      return (
                        <li key={t.to}>
                          <NavLink
                            to={t.to}
                            className={`relative flex h-9 items-center gap-2.5 rounded-lg px-3 text-sm font-semibold transition ${
                              active ? "bg-white/15 text-white" : "text-mist/80 hover:bg-navy-light hover:text-white"
                            }`}
                          >
                            {!g.sub && <g.Icon size={16} />}
                            <span className="min-w-0 flex-1 truncate">{t.label}</span>
                            {t.badge ? (
                              <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-600 px-1.5 text-[11px] font-extrabold text-white">
                                {t.badge > 99 ? "99+" : t.badge}
                              </span>
                            ) : null}
                          </NavLink>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
        </nav>
        <div className="flex items-center gap-2 border-t border-navy-line px-5 py-3 text-xs leading-tight">
          <div className="min-w-0 flex-1">
            <p className="truncate font-bold text-white">{[s.user.firstName, s.user.lastName].filter(Boolean).join(" ")}</p>
            <p className="text-mist/70">{ROLE_LABELS[s.user.role]}</p>
          </div>
          <ThemeCycleButton />
          <button className="btn btn-sm px-2 text-mist/80 hover:bg-navy-light hover:text-white" onClick={logout} title="Chiqish (qayta kirish: botga /admin)">
            <LogOut size={15} /> Chiqish
          </button>
        </div>
      </aside>

      {/* Telefon/planshet: yuqorida faqat guruh ichidagi bo'limlar (qaysi guruhdaligi pastki menyuda ko'rinadi) */}
      <header className="sticky top-0 z-30 bg-navy text-white shadow-sm md:hidden" style={{ paddingTop: "var(--safe-top)" }}>
        {chips ? (
          <div ref={tabs} className="no-scrollbar flex gap-1.5 overflow-x-auto px-4 py-2.5">
            {chips.map((t) => {
              const active = t.match.test(pathname);
              return (
                <NavLink
                  key={t.to}
                  to={t.to}
                  aria-current={active ? "page" : undefined}
                  className={`h-9 shrink-0 rounded-full px-4 text-sm font-bold leading-9 transition ${
                    active ? "bg-white text-navy" : "bg-navy-light text-mist hover:bg-navy-line"
                  }`}
                >
                  {t.label}
                  {t.badge ? (
                    <span className="ml-1.5 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-600 px-1.5 align-middle text-[11px] font-extrabold leading-none text-white">
                      {t.badge}
                    </span>
                  ) : null}
                </NavLink>
              );
            })}
          </div>
        ) : (
          <div className="flex h-14 items-center gap-3 px-4">
            <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="h-8 w-8" />
            <span className="font-display text-lg font-medium tracking-tight">{current.label}</span>
          </div>
        )}
      </header>

      <div className="md:pl-60">
        <main className="mx-auto w-full min-w-0 max-w-6xl px-4 pb-28 pt-5 sm:px-8 sm:pt-8 md:pb-10">
          <Outlet key={permsKey} />
        </main>
      </div>

      {/* Telefon/planshet: pastki navigatsiya */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur md:hidden" style={{ paddingBottom: "var(--safe-bottom)" }}>
        <ul className="grid" style={{ gridTemplateColumns: `repeat(${groups.length}, minmax(0, 1fr))` }}>
          {groups.map((g) => {
            const active = g.match.test(pathname);
            return (
              <li key={g.to}>
                <NavLink
                  to={g.to}
                  className={`flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-bold ${active ? "text-brand" : "text-ink-4"}`}
                >
                  <span className={`relative flex h-8 w-12 items-center justify-center rounded-full ${active ? "bg-brand-soft" : ""}`}>
                    <g.Icon size={21} strokeWidth={active ? 2.4 : 2} />
                    <Badge n={g.badge} />
                  </span>
                  {g.label}
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
