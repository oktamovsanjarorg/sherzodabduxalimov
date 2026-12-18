import { useQuery } from "@tanstack/react-query";
import {
  BookOpen,
  CalendarCheck,
  ChartColumn,
  Calculator,
  ClipboardCheck,
  ClipboardList,
  DatabaseBackup,
  FileSpreadsheet,
  House,
  LibraryBig,
  Megaphone,
  MessageCircle,
  PenLine,
  Sparkles,
  Tags,
  Trash2,
  UserCog,
  Eye,
  Users,
  UsersRound,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { api } from "../lib/api";
import { useDismissed, useReconcileDismissed } from "../lib/dismiss";
import { COUNT_KEYS, todoCounts } from "../lib/todo";
import { can, isOwner } from "../lib/session";

export interface NavItem {
  to: string;
  label: string;
  Icon: LucideIcon;
  /** Shu bo'limga tegishli sahifalar */
  match: RegExp;
  badge?: number;
}

export interface NavSection {
  title?: string;
  items: NavItem[];
  /** Kam ishlatiladigan bo'limlar: yig'ilgan turadi, bosilsa ochiladi */
  collapsible?: boolean;
}

/** Ruxsat bo'lsagina bo'lim chiqadi */
const only = (ok: boolean, item: NavItem): NavItem[] => (ok ? [item] : []);

/**
 * Admin navigatsiyasi: yon panel (kompyuter), ☰ panel va pastki menyu (telefon) shu bitta ro'yxatdan.
 * Tartib prod'dagi ishlatilish bo'yicha (AuditLog, 2026-11/12): o'quvchilar, ota-ona tasdiqlash, offline to'lov,
 * davomat va offline esse — har kuni; kontent, e'lon, tariflar — oyda bir-ikki marta («Boshqa» ichida)
 */
export function useNav(): { sections: NavSection[]; tabs: NavItem[]; all: NavItem[] } {
  const owner = isOwner();
  const dash = useQuery({ queryKey: ["dashboard"], queryFn: api.dashboard, refetchInterval: 30_000 });
  // Bosh sahifada yashirilgan xabar menyuda ham raqam bilan chiqmaydi (yangi ish qo'shilsa qaytadi)
  const { hidden } = useDismissed();
  useReconcileDismissed(dash.data && todoCounts(dash.data), (k) => COUNT_KEYS.has(k));
  const shown = (key: string, n?: number) => (n && !hidden(key, n) ? n : undefined);
  const essays = can("ESSAYS") ? shown("essays", dash.data?.pendingEssays) : undefined;
  const people =
    (can("STUDENTS") ? (shown("newStudents", dash.data?.newStudents) ?? 0) : 0) + (can("PARENTS") ? (shown("parents", dash.data?.pendingParents) ?? 0) : 0);
  const payments = can("PAYMENTS") ? shown("payments", dash.data?.pendingPayments) : undefined;
  const messages = can("PARENTS") ? dash.data?.waitingMessages || undefined : undefined;

  const students: NavItem = { to: "/students", label: "O'quvchilar", Icon: Users, match: /^\/students/, badge: people || undefined };
  const inbox: NavItem = { to: "/messages", label: "Xabarlar", Icon: MessageCircle, match: /^\/messages/, badge: messages };
  const attendance: NavItem = { to: "/attendance", label: "Davomat", Icon: CalendarCheck, match: /^\/attendance/ };
  const pay: NavItem = { to: "/payments", label: "To'lovlar", Icon: Wallet, match: /^\/payments/, badge: payments };
  const essaysItem: NavItem = { to: "/essays", label: "Esselar", Icon: PenLine, match: /^\/essays/, badge: essays };
  const external: NavItem = { to: "/external", label: "Offline testlar", Icon: FileSpreadsheet, match: /^\/external/ };

  const sections: NavSection[] = [
    { items: [{ to: "/", label: "Bugun", Icon: House, match: /^\/$/ }] },
    {
      title: "Har kunlik ish",
      items: [
        ...only(can("STUDENTS"), students),
        ...only(can("PARENTS"), inbox),
        ...only(can("GROUPS"), attendance),
        ...only(can("PAYMENTS"), pay),
        ...only(can("ESSAYS"), essaysItem),
        ...only(can("EXTERNAL"), external),
      ],
    },
    {
      title: "Tahlil",
      items: [
        ...only(can("STATS"), { to: "/stats", label: "Statistika", Icon: ChartColumn, match: /^\/stats/ }),
        ...only(can("STATS"), { to: "/advisor", label: "Yordamchi", Icon: Sparkles, match: /^\/advisor/ }),
        // Pul: faqat ega
        ...only(owner, { to: "/finance", label: "Hisob-kitob", Icon: Calculator, match: /^\/finance/ }),
      ],
    },
    {
      title: "Boshqaruv",
      items: [
        ...only(owner, { to: "/view-as", label: "Ko'rish rejimi", Icon: Eye, match: /^\/view-as/ }),
        ...only(owner, { to: "/staff", label: "Xodimlar", Icon: UserCog, match: /^\/staff/ }),
        ...only(can("TRASH"), { to: "/trash", label: "Korzinka", Icon: Trash2, match: /^\/trash/ }),
        ...only(owner, { to: "/backups", label: "Zaxira", Icon: DatabaseBackup, match: /^\/backups/ }),
      ],
    },
    {
      title: "Kontent va boshqalar",
      collapsible: true,
      items: [
        ...only(can("ANNOUNCE"), { to: "/announcements", label: "E'lonlar", Icon: Megaphone, match: /^\/announcements/ }),
        ...only(can("PARENTS"), { to: "/parents", label: "Ota-onalar", Icon: UsersRound, match: /^\/parents/ }),
        ...only(can("CONTENT"), { to: "/content", label: "Darslar", Icon: BookOpen, match: /^\/(content|lessons)/ }),
        ...only(can("CONTENT"), { to: "/tests", label: "Testlar", Icon: ClipboardList, match: /^\/tests/ }),
        ...only(can("CONTENT"), { to: "/questions", label: "Savollar banki", Icon: LibraryBig, match: /^\/questions/ }),
        ...only(can("BILLING"), { to: "/billing", label: "Tariflar", Icon: Tags, match: /^\/billing/ }),
      ],
    },
  ].filter((s) => s.items.length > 0);

  // Telefonning pastki menyusi: eng ko'p ishlatiladigan 4 ish (ruxsat bo'lganlari)
  const grade: NavItem = {
    to: can("ESSAYS") ? "/essays" : "/external",
    label: "Baholash",
    Icon: ClipboardCheck,
    match: /^\/(essays|external)/,
    badge: essays,
  };
  const tabs = [
    ...only(can("STUDENTS"), students),
    ...only(can("GROUPS"), attendance),
    ...only(can("PAYMENTS"), { ...pay, label: "To'lov" }),
    ...only(can("ESSAYS") || can("EXTERNAL"), grade),
  ];
  return { sections, tabs, all: sections.flatMap((s) => s.items) };
}
