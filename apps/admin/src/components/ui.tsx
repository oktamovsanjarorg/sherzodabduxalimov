import { Inbox, Loader2, X, type LucideIcon } from "lucide-react";
import { cloneElement, isValidElement, useEffect, useId, useState, type ReactElement, type ReactNode } from "react";

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  // Ilovalardagi «katta sarlavha»: qalin, zich; izoh ostida xira
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-x-4 gap-y-3 sm:mb-7">
      <div className="min-w-0 flex-1 basis-64">
        <h1 className="break-words text-[28px] leading-[1.15] sm:text-[32px]">{title}</h1>
        {/* Telefonda izoh 2 qatordan oshmaydi (bosilsa to'liq ochiladi) */}
        {subtitle && <Subtitle text={subtitle} />}
      </div>
      {/* Telefonda amallar bir qatorda suriladi (ikki-uch qatorga tushib, sahifani pastga surmasin) */}
      {actions && (
        <div className="no-scrollbar -mx-4 flex w-[calc(100%+2rem)] gap-2 overflow-x-auto px-4 sm:mx-0 sm:w-auto sm:flex-wrap sm:overflow-visible sm:px-0 [&>*]:shrink-0">
          {actions}
        </div>
      )}
    </div>
  );
}

function Subtitle({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <p
      onClick={() => setOpen(true)}
      className={`mt-1.5 max-w-2xl text-[15px] leading-snug text-ink-3 sm:line-clamp-none ${open ? "" : "line-clamp-2 cursor-pointer sm:cursor-auto"}`}
    >
      {text}
    </p>
  );
}

/** Telefonda pastki menyu ustida doim ko'rinadigan amal (masalan, «Saqlash»): uzun formada tepaga qaytish shart emas */
export function MobileBar({ children }: { children: ReactNode }) {
  return (
    <>
      <div className="h-16 md:hidden" />
      <div className="glass fixed inset-x-0 z-20 border-t border-line/70 px-4 py-2.5 md:hidden" style={{ bottom: "calc(4rem + var(--safe-bottom))" }}>
        {children}
      </div>
    </>
  );
}

/**
 * Oyna: telefonda pastdan chiqadigan "sheet" (tepasida tutqich), kompyuterda markazda.
 * Esc yoki fonga bosish yopadi
 */
export function Modal({
  title,
  onClose,
  children,
  footer,
  wide,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    // Orqadagi sahifa surilmasin
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => (window.removeEventListener("keydown", onKey), void (document.body.style.overflow = prev));
  }, [onClose]);
  return (
    <div
      className="fixed inset-0 z-50 flex animate-fade-in items-end justify-center bg-black/45 backdrop-blur-[2px] sm:items-start sm:overflow-y-auto sm:p-8 sm:pt-[8vh]"
      onMouseDown={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`flex max-h-[calc(100dvh-var(--safe-top)-12px)] w-full animate-sheet-up flex-col overflow-hidden rounded-t-[26px] bg-surface shadow-sheet sm:max-h-none sm:animate-pop-in sm:rounded-3xl ${wide ? "sm:max-w-4xl" : "sm:max-w-xl"}`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-full bg-ink-5/70 sm:hidden" aria-hidden />
        <div className="flex items-center gap-3 px-5 pb-3 pt-3 sm:px-6 sm:pt-5">
          <h2 className="min-w-0 flex-1 truncate text-[19px] font-bold">{title}</h2>
          <button
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-surface-3 text-ink-3 transition hover:bg-surface-4 hover:text-ink active:scale-90"
            onClick={onClose}
            aria-label="Yopish"
          >
            <X size={17} strokeWidth={2.5} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5 pt-1 sm:max-h-[70vh] sm:flex-none sm:px-6">{children}</div>
        {footer && (
          <div
            className="flex flex-wrap justify-end gap-2 border-t border-line bg-surface-2/60 px-5 py-3 sm:px-6"
            style={{ paddingBottom: "max(12px, var(--safe-bottom))" }}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  // iOS uslubidagi almashtirgich
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 inline-flex h-[28px] w-[46px] shrink-0 items-center rounded-full transition-colors duration-200 ${checked ? "bg-brand" : "bg-surface-4"}`}
      >
        <span
          className={`h-6 w-6 rounded-full bg-white shadow-[0_2px_6px_rgb(0_0_0/0.2),0_0_0_0.5px_rgb(0_0_0/0.06)] transition-transform duration-200 ease-[cubic-bezier(0.3,0.7,0.4,1.3)] ${checked ? "translate-x-5" : "translate-x-0.5"}`}
        />
      </button>
      <span>
        <span className="block text-[15px] font-semibold sm:text-sm">{label}</span>
        {hint && <span className="block text-[13px] text-ink-3 sm:text-xs">{hint}</span>}
      </span>
    </label>
  );
}

const tones = {
  green: "bg-emerald-50 text-emerald-700 ring-emerald-600/15",
  gray: "bg-surface-3 text-ink-2 ring-ink/5",
  amber: "bg-amber-50 text-amber-800 ring-amber-600/20",
  red: "bg-red-50 text-red-700 ring-red-600/15",
  blue: "bg-sky-50 text-sky-800 ring-sky-600/15",
  brand: "bg-brand-soft text-brand-dark ring-brand/15",
};
export function Badge({ tone = "gray", children }: { tone?: keyof typeof tones; children: ReactNode }) {
  // Telefonda uzun yorliq ekrandan chiqib ketmasin: kerak bo'lsa keyingi qatorga o'tadi
  return (
    <span
      className={`inline-flex max-w-full items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold leading-tight ring-1 ring-inset [overflow-wrap:anywhere] sm:shrink-0 sm:whitespace-nowrap ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

/** Ikki bosqichli o'chirish tugmasi: birinchi bosishda tasdiq so'raydi */
/** title: faqat ikonkali tugma uchun ekran o'quvchiga nom (standart "O'chirish") */
export function ConfirmButton({
  onConfirm,
  children,
  label = "O'chirilsinmi?",
  className = "btn-danger btn-sm",
  title = "O'chirish",
}: {
  onConfirm: () => void;
  children: ReactNode;
  label?: string;
  className?: string;
  title?: string;
}) {
  const [ask, setAsk] = useState(false);
  useEffect(() => {
    if (!ask) return;
    const t = setTimeout(() => setAsk(false), 4000);
    return () => clearTimeout(t);
  }, [ask]);
  return ask ? (
    <span className="inline-flex items-center gap-1">
      <span className="animate-fade-in text-xs font-semibold text-red-600">{label}</span>
      <button
        className="btn-sm btn animate-pop-in bg-red-600 text-white hover:bg-red-700"
        onClick={() => {
          setAsk(false);
          onConfirm();
        }}
      >
        Ha
      </button>
      <button className="btn-ghost btn-sm" onClick={() => setAsk(false)}>
        Yo'q
      </button>
    </span>
  ) : (
    <button className={className} onClick={() => setAsk(true)} title={title} aria-label={typeof children === "string" ? undefined : title}>
      {children}
    </button>
  );
}

export function Spinner({ className = "" }: { className?: string }) {
  return <Loader2 className={`animate-spin ${className}`} size={18} />;
}

export function Empty({ title, hint, action, Icon = Inbox }: { title: string; hint?: string; action?: ReactNode; Icon?: LucideIcon }) {
  return (
    <div className="card flex animate-fade-up flex-col items-center gap-1.5 px-6 py-14 text-center">
      <span className="mb-2 grid h-14 w-14 place-items-center rounded-[18px] bg-gradient-to-b from-brand-soft to-brand-soft/40 text-brand ring-1 ring-inset ring-brand/10">
        <Icon size={24} strokeWidth={1.9} />
      </span>
      <p className="text-[17px] font-semibold">{title}</p>
      {hint && <p className="max-w-md text-[15px] leading-snug text-ink-3 sm:text-sm">{hint}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  // Yorliq maydonga bog'lanadi (bosilsa maydon fokuslanadi, ekran o'quvchi nomini o'qiydi): bitta input/select/textarea bo'lsa
  const auto = useId();
  const one =
    isValidElement(children) && ["input", "select", "textarea"].includes(children.type as string) ? (children as ReactElement<{ id?: string }>) : null;
  const id = one ? (one.props.id ?? auto) : undefined;
  return (
    <div>
      <label className="label" htmlFor={id}>
        {label}
      </label>
      {one ? cloneElement(one, { id }) : children}
      {hint && <p className="mt-1 text-xs text-ink-3">{hint}</p>}
    </div>
  );
}

export { Chips, NoMatch, SearchBox, Segmented } from "./ui-lists";

/** Bosh harfli avatar (Kontaktlar uslubi): rang ismdan hisoblanadi, har safar bir xil */
const AVATAR = [
  "from-emerald-400 to-emerald-600",
  "from-sky-400 to-sky-600",
  "from-violet-400 to-violet-600",
  "from-amber-400 to-orange-500",
  "from-teal-400 to-teal-600",
  "from-blue-400 to-blue-600",
  "from-red-400 to-red-500",
  "from-slate-400 to-slate-600",
];
export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const initials = ((parts[0]?.[0] ?? "?") + (parts[1]?.[0] ?? "")).toUpperCase();
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-full bg-gradient-to-b font-semibold text-white ${AVATAR[h % AVATAR.length]}`}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}
    >
      {initials}
    </span>
  );
}
