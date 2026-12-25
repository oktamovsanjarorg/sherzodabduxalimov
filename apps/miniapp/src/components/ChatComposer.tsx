import { IconButton, Note } from "@onatili/ui";
import { Send } from "lucide-react";
import { useLayoutEffect, type RefObject } from "react";

/** 5 qatorgacha oʻsadi, keyin ichida suriladi */
const MAX_HEIGHT = 140;

/** Xabar yozish joyi: matnga qarab (Enter bosilmasa ham) balandlashadi */
export function ChatComposer({
  field,
  text,
  onText,
  onSend,
  onFocus,
  onResize,
  sending,
  error,
}: {
  field: RefObject<HTMLTextAreaElement>;
  text: string;
  onText: (text: string) => void;
  onSend: () => void;
  onFocus: () => void;
  onResize: () => void;
  sending: boolean;
  error: string | null;
}) {
  useLayoutEffect(() => {
    const fit = () => {
      const el = field.current;
      if (!el) return;
      el.style.height = "auto";
      const full = el.scrollHeight + el.offsetHeight - el.clientHeight;
      el.style.height = `${Math.min(full, MAX_HEIGHT)}px`;
      el.style.overflowY = full > MAX_HEIGHT ? "auto" : "hidden";
      onResize();
    };
    fit();
    // Telefon burilsa, matn boshqacha boʻlinadi
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [field, text, onResize]);
  return (
    <>
      {error && <Note tone="bad">{error}</Note>}
      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim() && !sending) onSend();
        }}
      >
        <textarea
          ref={field}
          value={text}
          onChange={(e) => onText(e.target.value)}
          onFocus={onFocus}
          rows={1}
          maxLength={3000}
          aria-label="Xabar"
          placeholder="Xabar yozing"
          className="min-h-[48px] min-w-0 flex-1 resize-none rounded-ds-ctl border-[1.5px] border-ds-line bg-ds-paper px-3.5 py-[11px] font-ds text-[16px] leading-[1.45] text-ds-ink outline-none placeholder:text-ds-faint focus:border-ds-brand"
        />
        <IconButton type="submit" label="Yuborish" disabled={!text.trim() || sending} className="!size-12 !bg-ds-brand !text-white disabled:opacity-45">
          <Send size={20} aria-hidden="true" />
        </IconButton>
      </form>
    </>
  );
}
