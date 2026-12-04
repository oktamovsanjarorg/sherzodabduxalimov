import { ADVICE_AREA_LABELS, ADVICE_SNOOZE_MS, type Advice, type AdviceArea } from "@onatili/shared";
import { Activity, BookOpen, CalendarCheck, ChevronRight, GraduationCap, PenLine, Users, Wallet, X, type LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { useDismissed, useReconcileDismissed } from "../lib/dismiss";

export const LEVEL = {
  urgent: { dot: "bg-red-500", bar: "border-l-red-500", tag: "Shoshilinch", tagCls: "text-red-600" },
  important: { dot: "bg-amber-400", bar: "border-l-amber-400", tag: "Muhim", tagCls: "text-amber-700" },
  idea: { dot: "bg-sky-400", bar: "border-l-sky-400", tag: "G'oya", tagCls: "text-sky-700" },
} as const;

export const AREA_ICON: Record<AdviceArea, LucideIcon> = {
  payments: Wallet,
  essays: PenLine,
  attendance: CalendarCheck,
  learning: GraduationCap,
  activity: Activity,
  parents: Users,
  content: BookOpen,
};

/** Bitta tavsiya: nima (sarlavha), nega (faktlar), nima qilish (tugma). ✕ — yashirish; son oshsa yoki 7 kunda hal bo'lmasa qaytadi */
export function AdviceItem({ a, onHide, showArea = true }: { a: Advice; onHide: () => void; showArea?: boolean }) {
  const L = LEVEL[a.level];
  const Icon = AREA_ICON[a.area];
  return (
    <div className="card flex gap-3.5 p-4">
      {/* Bildirishnoma uslubi: daraja rangidagi ikonka (yo'nalish belgisi bilan) */}
      <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-surface-3 text-ink-2">
        <Icon size={18} />
        <span className={`absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-surface ${L.dot}`} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-1.5 text-[12px] font-semibold">
          <span className={L.tagCls}>{L.tag}</span>
          {showArea && <span className="text-ink-4">· {ADVICE_AREA_LABELS[a.area]}</span>}
        </p>
        <p className="mt-0.5 text-[16px] font-semibold leading-snug sm:text-[15px]">{a.title}</p>
        <p className="mt-1 text-[14px] leading-relaxed text-ink-3">{a.why}</p>
        {a.action && (
          <Link to={a.action.to} className="btn-secondary btn-sm mt-2.5">
            {a.action.label} <ChevronRight size={14} />
          </Link>
        )}
      </div>
      <button
        className="tap -mr-1.5 -mt-1.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-4 transition hover:bg-surface-3 hover:text-ink active:scale-90"
        title="Bajarildi / yashirish"
        aria-label={`Yashirish: ${a.title}`}
        onClick={onHide}
      >
        <X size={17} />
      </button>
    </div>
  );
}

/** Hal bo'lgan tavsiyaning «yashirilgan» belgisi olinadi. all — serverdan kelgan to'liq ro'yxat (filtrlanmagan) */
export function useReconcileAdvice(all: Advice[] | undefined, scope: string) {
  const prefix = `adv:${scope}:`;
  useReconcileDismissed(all && Object.fromEntries(all.map((a) => [prefix + a.key, a.count])), (k) => k.startsWith(prefix));
}

/** Yashirish holati bilan tavsiyalar: shown — ko'rinadiganlar, gone — yashirilganlar */
export function useAdvice(items: Advice[], scope: string) {
  const { hidden, hide, restore } = useDismissed(ADVICE_SNOOZE_MS);
  const key = (a: Advice) => `adv:${scope}:${a.key}`;
  return {
    shown: items.filter((a) => !hidden(key(a), a.count)),
    gone: items.filter((a) => hidden(key(a), a.count)),
    hide: (a: Advice) => hide(key(a), a.count),
    restoreAll: (l: Advice[]) => restore(l.map(key)),
  };
}

/** Oddiy ro'yxat (bosh sahifa, o'quvchi sahifasi) */
export function AdviceList({ items, scope, limit }: { items: Advice[]; scope: string; limit?: number }) {
  const { shown, gone, hide, restoreAll } = useAdvice(items, scope);
  return (
    <div className="space-y-2">
      {shown.slice(0, limit).map((a) => (
        <AdviceItem key={a.key} a={a} onHide={() => hide(a)} />
      ))}
      {shown.length === 0 && limit === undefined && <p className="card p-4 text-sm font-semibold text-emerald-700">Hozircha tavsiya yo'q: hammasi joyida.</p>}
      {limit !== undefined && shown.length > limit && <p className="text-xs text-ink-3">Yana {shown.length - limit} ta tavsiya bor</p>}
      {gone.length > 0 && limit === undefined && (
        <button className="tap text-xs font-semibold text-ink-3 hover:text-ink hover:underline" onClick={() => restoreAll(gone)}>
          Yashirilganlarni ko'rsatish ({gone.length})
        </button>
      )}
    </div>
  );
}
