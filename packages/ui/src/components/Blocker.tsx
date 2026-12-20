import type { ReactNode } from "react";
import { cx } from "./cx";

/**
 * To'siq holati (bloklangan, Telegram'dan tashqarida, kutish): markazda belgi, sarlavha, bitta gap, bitta amal.
 * `action` majburiy: to'siqdan chiqish yo'li har doim bor.
 */
export function Blocker({ icon, title, text, action, bad }: { icon: ReactNode; title: ReactNode; text: ReactNode; action: ReactNode; bad?: boolean }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
      <span
        aria-hidden="true"
        className={cx("grid size-16 place-items-center rounded-[20px]", bad ? "bg-ds-pen-soft text-ds-pen" : "bg-ds-soft text-ds-brand-ink")}
      >
        {icon}
      </span>
      <h2 className="font-ds-serif text-[23px] font-semibold leading-[1.2]">{title}</h2>
      <p className="max-w-[320px] text-ds-sm text-ds-ink2">{text}</p>
      <div className="mt-1">{action}</div>
    </div>
  );
}

/** Tepadagi chiziq: internet yo'q yoki ma'lumot eskirgan. Qachongi ma'lumot ekanini aytadi; yuborish tugmalari xira, sababi yozilgan */
export function StaleBar({ since, children }: { since: ReactNode; children?: ReactNode }) {
  return (
    <div role="status" className="rounded-ds-ctl bg-ds-gold-soft px-3.5 py-2.5 text-ds-sm text-ds-gold-ink">
      <b className="font-semibold">Internet yoʻq.</b> Maʼlumot {since} dagi. {children ?? "Yuborish tugmalari internet qaytganda ishlaydi."}
    </div>
  );
}

/** Boshqa xodim ochgan ish: kim ochgan. 10 daqiqadan keyin o'zi bo'shaydi (qoida backend'da) */
export function Lock({ who, className }: { who: ReactNode; className?: string }) {
  return (
    <span
      className={cx(
        "inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-full bg-ds-gold-soft px-[9px] text-ds-xs font-semibold text-ds-gold",
        className,
      )}
    >
      <svg
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="5" y="11" width="14" height="10" rx="2" />
        <path d="M8 11V8a4 4 0 0 1 8 0v3" />
      </svg>
      {who} ochgan
    </span>
  );
}
