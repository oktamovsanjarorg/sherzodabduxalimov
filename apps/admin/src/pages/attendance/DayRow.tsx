import type { KeyboardEvent } from "react";
import type { Mark } from "./marks";

const BTN =
  "grid h-11 w-11 flex-none place-items-center rounded-ds-ctl outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-ds-brand-ink";
const NAME = "flex min-h-11 min-w-0 flex-1 flex-col justify-center text-left";
const Tick = () => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.6"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </svg>
);
const Cross = () => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.6"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="m6 6 12 12M18 6 6 18" />
  </svg>
);

/** Bir o'quvchi qatori (maket panel-03): ism, baho, keldi/kelmadi. Klaviatura: ↑↓ qator, Probel holat, 1–5 baho */
export function DayRow({
  name,
  mark,
  excused,
  absentSub,
  onToggle,
  onOpen,
  onKey,
}: {
  name: string;
  mark: Mark;
  /** Kelmasligi oldindan aytilgan */
  excused: boolean;
  /** Kelmagan boʻlsa ism tagida: sababi. Ustoz yozmaydi, bot soʻraydi */
  absentSub: string;
  onToggle: (present: boolean) => void;
  onOpen: () => void;
  onKey: (e: KeyboardEvent<HTMLDivElement>) => void;
}) {
  const title = <span className="truncate font-[550]">{name}</span>;
  return (
    <li className="border-t border-ds-line first:border-t-0">
      <div
        tabIndex={0}
        data-row
        aria-label={name}
        onKeyDown={onKey}
        className="flex min-h-[52px] items-center gap-1.5 px-3 py-1 outline-none focus-visible:bg-ds-soft focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ds-brand"
      >
        {mark.present ? (
          <button type="button" onClick={onOpen} className={NAME} aria-label={`${name}: baho va izoh`}>
            {title}
            {mark.note ? <span className="truncate text-ds-sm text-ds-ink2">{mark.note}</span> : null}
          </button>
        ) : (
          <div className={NAME}>
            {title}
            <span className="line-clamp-2 text-ds-sm text-ds-ink2 [overflow-wrap:anywhere]">{absentSub}</span>
          </div>
        )}
        {mark.present ? (
          <button
            type="button"
            onClick={onOpen}
            aria-label={mark.grade ? `Baho ${mark.grade}` : "Baho qoʻyish"}
            className={`${BTN} text-[17px] font-semibold ${mark.grade ? "bg-ds-soft text-ds-brand-ink" : "text-ds-faint"}`}
          >
            {mark.grade ?? "baho"}
          </button>
        ) : null}
        <button
          type="button"
          aria-pressed={mark.present}
          aria-label="Keldi"
          onClick={() => onToggle(true)}
          className={`${BTN} ${mark.present ? "bg-ds-brand text-white" : "bg-ds-well text-ds-ink2"}`}
        >
          <Tick />
        </button>
        <button
          type="button"
          aria-pressed={!mark.present}
          aria-label="Kelmadi"
          onClick={() => onToggle(false)}
          className={`${BTN} ${mark.present ? "bg-ds-well text-ds-ink2" : excused ? "bg-ds-ink2 text-white" : "bg-ds-pen text-white"}`}
        >
          <Cross />
        </button>
      </div>
    </li>
  );
}
