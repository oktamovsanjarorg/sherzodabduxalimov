import { useQuery } from "@tanstack/react-query";
import {
  BookOpen,
  CalendarCheck,
  ChartColumn,
  ClipboardCheck,
  ClipboardList,
  DatabaseBackup,
  FileSpreadsheet,
  GraduationCap,
  Home,
  House,
  LibraryBig,
  Megaphone,
  MoreHorizontal,
  PenLine,
  Sparkles,
  Tags,
  Trash2,
  UserCog,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { api } from "../lib/api";
import { useDismissed, useReconcileDismissed } from "../lib/dismiss";
import { COUNT_KEYS, todoCounts } from "../lib/todo";
import { can, isOwner } from "../lib/session";

export interface NavGroup {
  to: string;
  label: string;
  Icon: LucideIcon;
  /** Shu guruhga tegishli sahifalar */
  match: RegExp;
  /** Guruh ichidagi bo'limlar (yuqorida almashtirgich sifatida chiqadi) */
  sub?: { to: string; label: string; match: RegExp; badge?: number; Icon?: LucideIcon }[];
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
    ...only(can("PAYMENTS"), { to: "/payments", Icon: Wallet, label: "To'lovlar", match: /^\/payments/, badge: payments || undefined }),
    ...only(can("BILLING"), { to: "/billing", Icon: Tags, label: "Tariflar", match: /^\/billing/ }),
    ...only(owner, { to: "/staff", Icon: UserCog, label: "Xodimlar", match: /^\/staff/ }),
    ...only(can("TRASH"), { to: "/trash", Icon: Trash2, label: "Korzinka", match: /^\/trash/ }),
    ...only(owner, { to: "/backups", Icon: DatabaseBackup, label: "Zaxira", match: /^\/backups/ }),
  ];
  const groups: NavGroup[] = [
    {
      to: "/",
      label: "Asosiy",
      Icon: Home,
      match: /^\/($|stats|advisor)/,
      sub: [
        { to: "/", Icon: House, label: "Bugun", match: /^\/$/ },
        ...only(can("STATS"), { to: "/advisor", Icon: Sparkles, label: "Yordamchi", match: /^\/advisor/ }),
        ...only(can("STATS"), { to: "/stats", Icon: ChartColumn, label: "Statistika", match: /^\/stats/ }),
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
            { to: "/content", Icon: BookOpen, label: "Darslar", match: /^\/(content|lessons)/ },
            { to: "/tests", Icon: ClipboardList, label: "Testlar", match: /^\/tests/ },
            { to: "/questions", Icon: LibraryBig, label: "Savollar banki", match: /^\/questions/ },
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
        ...only(can("ESSAYS"), { to: "/essays", Icon: PenLine, label: "Esselar", match: /^\/essays/, badge: essays || undefined }),
        ...only(can("EXTERNAL"), { to: "/external", Icon: FileSpreadsheet, label: "Offline testlar", match: /^\/external/ }),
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
        ...only(can("STUDENTS"), { to: "/students", Icon: Users, label: "O'quvchilar", match: /^\/(students|parents)/, badge: people || undefined }),
        ...only(can("GROUPS"), { to: "/attendance", Icon: CalendarCheck, label: "Davomat", match: /^\/attendance/ }),
        ...only(can("ANNOUNCE"), { to: "/announcements", Icon: Megaphone, label: "E'lonlar", match: /^\/announcements/ }),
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
