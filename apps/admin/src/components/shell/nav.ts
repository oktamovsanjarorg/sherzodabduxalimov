import type { AdminToday } from "@onatili/shared";
import type { NavItem } from "@onatili/ui";
import {
  BookOpen,
  CalendarCheck,
  ChartColumn,
  FileText,
  House,
  Megaphone,
  MessageCircle,
  PenLine,
  Settings,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { R } from "../../lib/routes";
import { can } from "../../lib/session";
import { useAdminToday } from "../../lib/today-api";

type NavIcon = NavItem<string>["icon"];

export interface PanelLink {
  key: string;
  to: string;
  label: string;
  Icon: LucideIcon;
  /** Telefondagi pastki menyu belgisi (faqat shu yerda chiqadiganlarda) */
  glyph?: NavIcon;
  /** Shu boʻlimga tegishli manzillar */
  match: RegExp;
  badge?: number;
}

export interface SideSection {
  title?: string;
  items: PanelLink[];
}

/** Ruxsat boʻlsagina boʻlim chiqadi (asl tekshiruv backend'da) */
const only = (ok: boolean, item: PanelLink): PanelLink[] => (ok ? [item] : []);

/** Menyudagi sonlar: har biri oʻz ruxsati bilan keladi (ruxsat yoʻq boʻlsa null) */
export function navBadges(todo: AdminToday["todo"] | undefined) {
  return {
    grading: todo?.grading ?? 0,
    payments: (todo?.overduePayments?.count ?? 0) + (todo?.receipts ?? 0),
    students: (todo?.newStudents ?? 0) + (todo?.parentRequests ?? 0),
    messages: todo?.waitingMessages ?? 0,
  };
}

/** «Sozlamalar» ichidagi sahifalar: kompyuterda shu boʻlim tanlangan koʻrinadi */
const SETTINGS = /^\/(yana|korish-rejimi|xodimlar|narxlar|ochirilganlar|zaxira|hisob-kitob|maslahat|ota-onalar)(\/|$)/;

/**
 * Panel navigatsiyasi (panel-01, panel-02): telefonda pastki 5 tab, kompyuterda yon menyu.
 * Kam ishlatiladiganlar telefonda ☰ («Yana»), kompyuterda yon menyuning pastki guruhida
 */
export function usePanelNav(): { tabs: PanelLink[]; side: SideSection[] } {
  const b = navBadges(useAdminToday().data?.todo);
  const today: PanelLink = { key: "today", to: R.today, label: "Bugun", Icon: House, glyph: "home", match: /^\/$/ };
  const attendance: PanelLink = { key: "attendance", to: R.attendance, label: "Davomat", Icon: CalendarCheck, glyph: "attendance", match: /^\/davomat/ };
  const grading: PanelLink = { key: "grading", to: R.grading, label: "Baholash", Icon: PenLine, glyph: "pen", match: /^\/baholash/, badge: b.grading };
  const payments: PanelLink = { key: "payments", to: R.payments, label: "Toʻlovlar", Icon: Wallet, glyph: "wallet", match: /^\/tolovlar/, badge: b.payments };
  const students: PanelLink = { key: "students", to: R.students, label: "Oʻquvchilar", Icon: Users, glyph: "users", match: /^\/oquvchilar/, badge: b.students };
  const messages: PanelLink = { key: "messages", to: R.messages, label: "Xabarlar", Icon: MessageCircle, match: /^\/xabarlar/, badge: b.messages };

  const daily = [...only(can("GROUPS"), attendance), ...only(can("ESSAYS"), grading), ...only(can("PAYMENTS"), payments), ...only(can("STUDENTS"), students)];
  const side: SideSection[] = [
    { items: [today] },
    { title: "Har kunlik ish", items: [...daily, ...only(can("PARENTS"), messages)] },
    {
      title: "Natija va tahlil",
      items: [
        ...only(can("EXTERNAL"), { key: "tests", to: R.tests, label: "Testlar", Icon: FileText, match: /^\/sinovlar/ }),
        ...only(can("STATS"), { key: "stats", to: R.stats, label: "Statistika", Icon: ChartColumn, match: /^\/statistika/ }),
      ],
    },
    {
      title: "Kam ishlatiladigan",
      items: [
        ...only(can("ANNOUNCE"), { key: "announcements", to: R.announcements, label: "Eʼlonlar", Icon: Megaphone, match: /^\/elonlar/ }),
        ...only(can("CONTENT"), { key: "content", to: R.content, label: "Darslar va testlar", Icon: BookOpen, match: /^\/kontent/ }),
        { key: "more", to: R.more, label: "Sozlamalar", Icon: Settings, match: SETTINGS },
      ],
    },
  ].filter((s) => s.items.length > 0);

  // Telefon: pastki menyu qisqa nom bilan («Toʻlov»)
  const tabs = [today, ...daily.map((t) => (t.key === "payments" ? { ...t, label: "Toʻlov" } : t))];
  return { tabs, side };
}

/** Telefonda tepadagi nom (sahifa sarlavhasi yuqoriga surilgach chiqadi) */
const TITLES: [RegExp, string][] = [
  [/^\/$/, "Bugun"],
  [/^\/davomat/, "Davomat"],
  [/^\/baholash/, "Baholash"],
  [/^\/tolovlar/, "Toʻlovlar"],
  [/^\/oquvchilar/, "Oʻquvchilar"],
  [/^\/ota-onalar/, "Ota-onalar"],
  [/^\/xabarlar/, "Xabarlar"],
  [/^\/sinovlar/, "Testlar"],
  [/^\/statistika/, "Statistika"],
  [/^\/maslahat/, "Maslahatlar"],
  [/^\/hisob-kitob/, "Hisob-kitob"],
  [/^\/elonlar/, "Eʼlonlar"],
  [/^\/kontent/, "Darslar va testlar"],
  [/^\/yana/, "Yana"],
  [/^\/xodimlar/, "Xodimlar"],
  [/^\/narxlar/, "Narxlar va karta"],
  [/^\/ochirilganlar/, "Oʻchirilganlar"],
  [/^\/zaxira/, "Zaxira nusxa"],
  [/^\/korish-rejimi/, "Koʻrish rejimi"],
];
export const pageTitle = (pathname: string) => TITLES.find(([re]) => re.test(pathname))?.[1] ?? "Ona tili paneli";
