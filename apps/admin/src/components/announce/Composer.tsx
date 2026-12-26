import { ANNOUNCE_CAPTION_MAX, ANNOUNCE_TEXT_MAX } from "@onatili/shared";
import { cx } from "@onatili/ui";
import { BellOff, Bold, ChevronDown, Code, Image, Italic, Link2, type LucideIcon, Paperclip, PencilLine, Strikethrough, X } from "lucide-react";
import { useRef } from "react";
import { FOCUS } from "../PanelUi";
import { dayTime } from "../tg/tg-ui";
import { Writer } from "../tg/Writer";
import type { ExtrasView } from "./ExtrasSheet";
import type { Draft } from "./useDraft";
import type { Target } from "./useTarget";

/** Chegaraga shuncha belgi qolganda hisoblagich chiqadi */
const NEAR_LIMIT = 100;

/** Kanal ostidagi yozish joyi: «Kimga» qatori, qoʻshilgan narsalar va matn */
export function Composer({
  draft,
  target,
  formatting,
  onFormatting,
  onTarget,
  onExtras,
  onSend,
}: {
  draft: Draft;
  target: Target;
  formatting: boolean;
  onFormatting: (on: boolean) => void;
  onTarget: () => void;
  onExtras: (view: ExtrasView) => void;
  onSend: () => void;
}) {
  const field = useRef<HTMLTextAreaElement>(null);
  const { f, set, problem, busy } = draft;
  const max = f.photoFileId ? ANNOUNCE_CAPTION_MAX : ANNOUNCE_TEXT_MAX;
  const near = f.text.length > max - NEAR_LIMIT;
  return (
    <>
      <div className="flex flex-wrap gap-1.5 empty:hidden">
        {f.id && (
          <Chip Icon={PencilLine} off="Tahrirlashni yopish" onOff={draft.reset}>
            {f.scheduledAt ? `${dayTime(f.scheduledAt)} da ketadigan eʼlon` : "Qoralama"}
          </Chip>
        )}
        {draft.upload.isPending ? (
          <Chip Icon={Image}>Rasm yuklanmoqda…</Chip>
        ) : (
          f.photoFileId && (
            <Chip Icon={Image} off="Rasmni olib tashlash" onOff={() => set({ photoFileId: null })}>
              Rasm
            </Chip>
          )
        )}
        {f.buttonText && (
          <Chip Icon={Link2} off="Tugmani olib tashlash" onOff={() => set({ buttonText: null, buttonUrl: null })} onOpen={() => onExtras("button")}>
            {f.buttonText}
          </Chip>
        )}
        {f.silent && (
          <Chip Icon={BellOff} off="Ovoz bilan yuborish" onOff={() => set({ silent: false })}>
            Ovozsiz
          </Chip>
        )}
      </div>
      {formatting && <FormatBar field={field.current} text={f.text} onText={(text) => set({ text })} onClose={() => onFormatting(false)} />}
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={onTarget} className={cx("flex min-h-[40px] min-w-0 items-center gap-1 px-1.5 text-left text-[14px]", FOCUS)}>
          <span className="flex-none text-ds-ink2">Kimga:</span>
          <span className="min-w-0 truncate text-ds-brand-ink">{target.who}</span>
          <span className="flex-none text-ds-brand-ink">{target.count === undefined ? "" : `· ${target.count} kishi`}</span>
          <ChevronDown size={15} className="flex-none text-ds-ink2" aria-hidden="true" />
        </button>
        {near && (
          <span className={cx("flex-none pr-2 text-[13px]", f.text.length > max ? "text-ds-pen" : "text-ds-ink2")}>
            {f.text.length} / {max}
          </span>
        )}
      </div>
      <Writer
        field={field}
        value={f.text}
        onChange={(text) => set({ text })}
        onSend={onSend}
        label="Eʼlon yozing"
        maxLength={ANNOUNCE_TEXT_MAX}
        ready={!problem && target.ready && !target.empty}
        busy={busy}
        left={
          <button
            type="button"
            aria-label="Rasm, tugma, vaqt va boshqalar"
            onClick={() => onExtras("menu")}
            className={cx("grid size-11 flex-none place-items-center rounded-full text-ds-ink2", FOCUS)}
          >
            <Paperclip size={20} aria-hidden="true" />
          </button>
        }
      />
    </>
  );
}

function Chip({ Icon, children, off, onOff, onOpen }: { Icon: LucideIcon; children: string; off?: string; onOff?: () => void; onOpen?: () => void }) {
  const body = (
    <>
      <Icon size={15} className="flex-none text-ds-brand-ink" aria-hidden="true" />
      <span className="truncate">{children}</span>
    </>
  );
  return (
    <span className={cx("flex h-9 min-w-0 max-w-full items-center rounded-full bg-ds-soft pl-3 text-[14px]", !onOff && "pr-3")}>
      {onOpen ? (
        <button type="button" onClick={onOpen} className={cx("flex h-9 min-w-0 items-center gap-1.5", FOCUS)}>
          {body}
        </button>
      ) : (
        <span className="flex min-w-0 items-center gap-1.5">{body}</span>
      )}
      {onOff && (
        <button type="button" aria-label={off} onClick={onOff} className={cx("grid size-9 flex-none place-items-center rounded-full text-ds-ink2", FOCUS)}>
          <X size={15} aria-hidden="true" />
        </button>
      )}
    </span>
  );
}

/** Matnni bezash: tanlangan qismni belgilaydi, tanlanmagan boʻlsa kursor joyiga qoʻyadi */
function FormatBar({ field, text, onText, onClose }: { field: HTMLTextAreaElement | null; text: string; onText: (t: string) => void; onClose: () => void }) {
  const wrap = (open: string, close = open) => {
    if (!field) return;
    const { selectionStart: a, selectionEnd: b } = field;
    const inner = text.slice(a, b) || (close ? "matn" : "");
    onText(text.slice(0, a) + open + inner + close + text.slice(b));
    requestAnimationFrame(() => {
      field.focus();
      field.setSelectionRange(a + open.length, a + open.length + inner.length);
    });
  };
  const tools: [string, LucideIcon, string][] = [
    ["Qalin", Bold, "**"],
    ["Kursiv", Italic, "__"],
    ["Oʻchirilgan", Strikethrough, "~~"],
    ["Kod", Code, "`"],
  ];
  const cls = cx("grid h-11 min-w-10 place-items-center rounded-ds-ctl text-ds-brand-ink", FOCUS);
  // Bosilganda maydon fokusi (va telefon klaviaturasi) yopilmasin
  const keep = (e: { preventDefault: () => void }) => e.preventDefault();
  return (
    <div role="toolbar" aria-label="Matnni bezash" className="flex items-center" onMouseDown={keep}>
      {tools.map(([label, Icon, mark]) => (
        <button key={label} type="button" aria-label={label} title={label} className={cls} onClick={() => wrap(mark)}>
          <Icon size={18} aria-hidden="true" />
        </button>
      ))}
      <button type="button" title="Oluvchining ismi" className={cx(cls, "px-2 text-[14px] font-semibold")} onClick={() => wrap("{ism}", "")}>
        {"{ism}"}
      </button>
      <button type="button" aria-label="Bezash qatorini yopish" className={cx(cls, "ml-auto text-ds-ink2")} onClick={onClose}>
        <X size={17} aria-hidden="true" />
      </button>
    </div>
  );
}
