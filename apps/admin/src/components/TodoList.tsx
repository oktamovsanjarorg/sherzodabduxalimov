import { CheckCircle2, ChevronRight, EyeOff, X } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useDismissed } from "../lib/dismiss";
import type { TodoItem } from "../lib/todo";

/** Birdaniga ko'rinadigan xabarlar; qolgani «Yana N ta» tugmasi ostida */
const LIMIT = 8;

/** Qator ikonkasi rangi (iOS Sozlamalar uslubi: rangli kvadrat, oq belgi) */
const TONES: Record<TodoItem["tone"], string> = {
  amber: "bg-amber-500",
  brand: "bg-brand",
  red: "bg-red-500",
  gray: "bg-slate-400",
};
const LINK_BTN = "tap text-xs font-semibold text-ink-3 hover:text-ink hover:underline";

/** Bosh sahifadagi «Bugun» bo'limi */
export function TodoList({ items }: { items: TodoItem[] }) {
  const { hidden, hide, restore } = useDismissed();
  const [all, setAll] = useState(false);
  const visible = items.filter((i) => !hidden(i.key, i.count));
  const gone = items.filter((i) => hidden(i.key, i.count));
  const rest = visible.length - LIMIT;

  return (
    <section className="space-y-2">
      <h2 className="section-title mb-3 px-1">Bugun</h2>
      {visible.length > 0 && (
        <div className="card divide-y divide-line overflow-hidden">
          {visible.slice(0, all ? undefined : LIMIT).map((i) => (
            <Todo key={i.key} i={i} onHide={() => hide(i.key, i.count)} />
          ))}
        </div>
      )}
      {rest > 0 && (
        <button className="btn-secondary w-full" onClick={() => setAll(!all)}>
          {all ? "Kamroq ko'rsatish" : `Yana ${rest} ta ish`}
        </button>
      )}
      {items.length === 0 && (
        <div className="card flex items-center gap-3 p-4 text-[15px] font-semibold text-emerald-700">
          <span className="grid h-8 w-8 place-items-center rounded-[9px] bg-emerald-500 text-white">
            <CheckCircle2 size={18} />
          </span>
          Hammasi joyida, kutayotgan ish yo'q
        </div>
      )}
      {visible.length === 0 && gone.length > 0 && (
        <div className="card flex items-center gap-3 p-4 text-sm font-semibold text-ink-2">
          <EyeOff size={20} className="shrink-0" /> Kutayotgan {gone.length} ta ish bor, hammasi yashirilgan
        </div>
      )}
      {gone.length > 0 && (
        <button className={LINK_BTN} onClick={() => restore(gone.map((i) => i.key))}>
          Yashirilganlarni ko'rsatish ({gone.length})
        </button>
      )}
    </section>
  );
}

/** Xabar: bosilsa tegishli sahifaga o'tadi; ✕ — yashirish (yangi ish qo'shilsa qaytadi) */
function Todo({ i, onHide }: { i: TodoItem; onHide: () => void }) {
  return (
    <div className="group flex items-center transition-colors hover:bg-surface-2 active:bg-surface-3">
      <Link to={i.to} className="flex min-w-0 flex-1 items-center gap-3.5 py-3 pl-4">
        <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-[9px] text-white shadow-sm ${TONES[i.tone]}`}>
          <i.Icon size={18} strokeWidth={2.2} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[16px] font-semibold leading-snug sm:text-[15px]">{i.title}</span>
          <span className="block text-[13px] leading-snug text-ink-3">{i.hint}</span>
        </span>
        <ChevronRight size={18} className="shrink-0 text-ink-5" />
      </Link>
      <button
        className="tap mx-1.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-4 opacity-70 transition hover:bg-surface-3 hover:opacity-100 active:scale-90"
        onClick={onHide}
        title="Yashirish"
        aria-label={`Yashirish: ${i.title}`}
      >
        <X size={17} />
      </button>
    </div>
  );
}
