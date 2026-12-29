import type { AdminToday, Permission } from "@onatili/shared";
import {
  BookOpen,
  Calculator,
  ChartColumn,
  DatabaseBackup,
  Eye,
  FileText,
  Megaphone,
  MessageCircle,
  Sparkles,
  Trash2,
  UserCog,
  UsersRound,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { R } from "../../lib/routes";

export interface MoreItem {
  key: string;
  to: string;
  label: string;
  sub: string;
  Icon: LucideIcon;
  /** Kerakli ruxsat; "owner": faqat ega (ustoz) */
  perm: Permission | "owner";
  /** Kompyuterda yon menyuda bor: «Sozlamalar»da takrorlanmaydi */
  inSide?: boolean;
  badge?: number;
}

/** Roʻyxatlardan olinadigan qisqa izohlar (yuklanmagan boʻlsa, doimiy matn qoladi) */
export interface MoreFacts {
  todo?: AdminToday["todo"];
  sentAnnouncements?: number;
  staff?: { teachers: number; assistants: number };
  trash?: number;
  lastBackup?: string;
}

/**
 * «Yana» (panel-18): kam ishlatiladigan boʻlimlar, guruhlab. Hisob-kitob, Maslahatlar va Ota-onalar keyingi
 * boʻlaklarda (R-13, R-14) Statistika va Oʻquvchilarga qoʻshiladi: ungacha shu yerda turadi
 */
export function moreGroups(f: MoreFacts): MoreItem[][] {
  const waiting = f.todo?.waitingMessages ?? 0;
  return [
    [
      {
        key: "messages",
        to: R.messages,
        label: "Xabarlar",
        sub: waiting ? `${waiting} ta javob kutmoqda` : "Ota-ona va oʻquvchilar bilan yozishma",
        Icon: MessageCircle,
        perm: "PARENTS",
        inSide: true,
        badge: waiting,
      },
      { key: "tests", to: R.tests, label: "Testlar", sub: "Sinov natijalari va tahlil", Icon: FileText, perm: "EXTERNAL", inSide: true },
      { key: "stats", to: R.stats, label: "Statistika", sub: "Oʻquv va toʻlov", Icon: ChartColumn, perm: "STATS", inSide: true },
      { key: "finance", to: R.finance, label: "Hisob-kitob", sub: "Tushum, chiqim va AI xarajati", Icon: Calculator, perm: "owner" },
      { key: "advisor", to: R.advisor, label: "Maslahatlar", sub: "Nimaga eʼtibor berish kerak", Icon: Sparkles, perm: "STATS" },
    ],
    [
      {
        key: "announcements",
        to: R.announcements,
        label: "Eʼlonlar",
        sub: f.sentAnnouncements ? `${f.sentAnnouncements} ta yuborilgan` : "Hammaga yoki guruhga xabar",
        Icon: Megaphone,
        perm: "ANNOUNCE",
        inSide: true,
      },
      { key: "content", to: R.content, label: "Darslar va testlar", sub: "Kontent, savollar banki", Icon: BookOpen, perm: "CONTENT", inSide: true },
      { key: "parents", to: R.parents, label: "Ota-onalar", sub: "Soʻrovlar va bogʻlangan ota-onalar", Icon: UsersRound, perm: "PARENTS" },
    ],
    [
      {
        key: "staff",
        to: R.staff,
        label: "Xodimlar",
        sub: f.staff ? `${f.staff.teachers} ustoz, ${f.staff.assistants} yordamchi` : "Yordamchilar va ruxsatlari",
        Icon: UserCog,
        perm: "owner",
      },
      { key: "billing", to: R.billing, label: "Narxlar va karta", sub: "Oylik, esse tekshiruvi", Icon: Wallet, perm: "BILLING" },
      {
        key: "trash",
        to: R.trash,
        label: "Oʻchirilganlar",
        sub: f.trash ? `${f.trash} ta, istalgan payt tiklanadi` : "Istalgan payt tiklanadi",
        Icon: Trash2,
        perm: "TRASH",
      },
      { key: "viewAs", to: R.viewAs, label: "Koʻrish rejimi", sub: "Ilovani oʻquvchi yoki ota-ona koʻzi bilan", Icon: Eye, perm: "owner" },
      {
        key: "backups",
        to: R.backups,
        label: "Zaxira nusxa",
        sub: f.lastBackup ? `Oxirgisi ${f.lastBackup}` : "Har kecha 03:00 da",
        Icon: DatabaseBackup,
        perm: "owner",
      },
    ],
  ];
}
