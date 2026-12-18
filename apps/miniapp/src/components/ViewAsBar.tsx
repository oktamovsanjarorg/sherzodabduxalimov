import { exitViewAs } from "../lib/viewAs";

/** Ko'rish rejimi tasmasi: ekran tepasida doimiy, yopib bo'lmaydi. Hamma narsa faqat o'qish uchun */
export function ViewAsBar({ name }: { name: string | null }) {
  return (
    <div
      role="status"
      className="sticky top-0 z-[100] flex items-center justify-between gap-2 bg-amber-500 px-3 pb-1.5 pt-[calc(theme(spacing.safe-top)+6px)] text-[13px] font-semibold text-black"
    >
      <span className="min-w-0 truncate">👁 Ko'rish rejimi: {name ?? "…"}</span>
      <button type="button" onClick={exitViewAs} className="tap shrink-0 rounded-full bg-black/15 px-3 py-1 text-xs font-bold">
        chiqish
      </button>
    </div>
  );
}
