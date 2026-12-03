import { ROLE_LABELS } from "@onatili/shared";
import { Archive, BarChart3, Megaphone, ChevronRight, CreditCard, LogOut, Sparkles, Tags, Trash2, Users, UsersRound, type LucideIcon } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useNavGroups } from "../components/Layout";
import { ThemeSwitch } from "../components/ThemeSwitch";
import { Avatar } from "../components/ui";
import { can, clearSession, isOwner, loadSession } from "../lib/session";

type Item = { to: string; label: string; hint: string; Icon: LucideIcon; badge?: number; ok: boolean; tile: string };

/** Telefondagi «Ko'proq»: pastki menyuga sig'magan bo'limlar va hisobdan chiqish */
export function MorePage() {
  const navigate = useNavigate();
  const s = loadSession()!;
  const more = useNavGroups().find((g) => g.to === "/more");
  const money: Item[] = [
    { to: "/announcements", label: "E'lonlar", hint: "Hammaga yoki guruhga xabar yuborish", Icon: Megaphone, tile: "bg-orange-500", ok: can("ANNOUNCE") },
    {
      to: "/payments",
      label: "To'lovlar",
      hint: "Cheklar, obunalar, qarzdorlar",
      Icon: CreditCard,
      tile: "bg-emerald-500",
      badge: more?.badge,
      ok: can("PAYMENTS"),
    },
    { to: "/billing", label: "Tariflar va karta", hint: "Narxlar, karta raqami, esse narxi", Icon: Tags, tile: "bg-blue-500", ok: can("BILLING") },
    { to: "/staff", label: "Xodimlar", hint: "Yordamchi qo'shish va ruxsatlar", Icon: Users, tile: "bg-violet-500", ok: isOwner() },
    { to: "/trash", label: "Korzinka", hint: "O'chirilganlarni tiklash", Icon: Trash2, tile: "bg-slate-500", ok: can("TRASH") },
    { to: "/backups", label: "Zaxira nusxalar", hint: "Ma'lumotlar bazasi zaxirasi", Icon: Archive, tile: "bg-sky-500", ok: isOwner() },
  ];
  const work: Item[] = [
    { to: "/advisor", label: "Yordamchi", hint: "Nima qilish kerak: aniq tavsiyalar", Icon: Sparkles, tile: "bg-amber-500", ok: can("STATS") },
    { to: "/stats", label: "Statistika", hint: "Oy bo'yicha natija va davomat", Icon: BarChart3, tile: "bg-teal-500", ok: can("STATS") },
    { to: "/parents", label: "Ota-onalar", hint: "Ulangan ota-onalar ro'yxati", Icon: UsersRound, tile: "bg-red-400", ok: can("PARENTS") },
  ];
  return (
    <div className="space-y-5">
      <h1 className="sr-only">Ko'proq</h1>
      <div className="card flex items-center gap-3 p-4">
        <Avatar name={[s.user.firstName, s.user.lastName].filter(Boolean).join(" ")} size={52} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[19px] font-semibold">{[s.user.firstName, s.user.lastName].filter(Boolean).join(" ")}</p>
          <p className="text-sm text-ink-3">{ROLE_LABELS[s.user.role]}</p>
        </div>
      </div>
      <List title="Pul va boshqaruv" items={money.filter((i) => i.ok)} />
      <List title="Foydali" items={work.filter((i) => i.ok)} />
      <ThemeSwitch />
      <button
        className="btn w-full bg-surface text-red-600 shadow-card hover:bg-surface-2"
        onClick={() => {
          clearSession();
          navigate("/login");
        }}
      >
        <LogOut size={16} /> Chiqish
      </button>
      <p className="text-center text-xs text-ink-4">Qayta kirish: botga /admin deb yozing</p>
    </div>
  );
}

function List({ title, items }: { title: string; items: Item[] }) {
  if (!items.length) return null;
  return (
    <section>
      <h2 className="mb-2 px-1 text-[13px] font-semibold text-ink-3">{title}</h2>
      <ul className="card divide-y divide-line overflow-hidden p-0">
        {items.map((i) => (
          <li key={i.to}>
            <Link to={i.to} className="flex min-h-[58px] items-center gap-3.5 px-4 py-2.5 transition-colors hover:bg-surface-2 active:bg-surface-3">
              <span className={`grid h-[30px] w-[30px] shrink-0 place-items-center rounded-[8px] text-white shadow-sm ${i.tile}`}>
                <i.Icon size={17} strokeWidth={2.2} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-medium leading-snug">{i.label}</span>
                <span className="block truncate text-[13px] text-ink-3">{i.hint}</span>
              </span>
              {i.badge ? (
                <span className="flex h-6 min-w-[24px] items-center justify-center rounded-full bg-red-500 px-1.5 text-xs font-bold tabular-nums text-white">
                  {i.badge}
                </span>
              ) : null}
              <ChevronRight size={18} className="text-ink-5" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
