import { cx } from "@onatili/ui";
import { SendHorizontal } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import { FOCUS } from "../PanelUi";

/** 6 qatorgacha oʻsadi, keyin ichida suriladi. Klaviatura ochiq tor ekranda kamroq: yuqorida yozishma ham koʻrinsin */
const maxHeight = () => Math.min(154, Math.max(66, (window.visualViewport?.height ?? window.innerHeight) * 0.3));

/** Yozish joyi: chapda ixtiyoriy tugma (biriktirish), oʻngda yuborish. Matnga qarab balandlashadi */
export function Writer({
  field,
  value,
  onChange,
  onSend,
  label,
  maxLength,
  ready,
  busy,
  enterSends,
  left,
}: {
  field?: RefObject<HTMLTextAreaElement>;
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  label: string;
  maxLength: number;
  ready: boolean;
  busy: boolean;
  /** Kompyuterda Enter yuboradi (telefonda doim yangi qator) */
  enterSends?: boolean;
  left?: ReactNode;
}) {
  const own = useRef<HTMLTextAreaElement>(null);
  const ref = field ?? own;
  const fit = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const max = maxHeight();
    el.style.height = "auto";
    el.style.overflowY = el.scrollHeight > max ? "auto" : "hidden";
    el.style.height = `${Math.min(el.scrollHeight, max)}px`;
  }, [ref]);
  useLayoutEffect(fit, [fit, value]);
  // Klaviatura ochilsa yoki telefon burilsa, balandlik qayta hisoblanadi
  useEffect(() => {
    const vv = window.visualViewport;
    vv?.addEventListener("resize", fit);
    return () => vv?.removeEventListener("resize", fit);
  }, [fit]);
  const submit = () => {
    if (ready && !busy) onSend();
  };
  return (
    <form
      className="flex min-h-11 items-end rounded-[22px] bg-ds-soft focus-within:shadow-[inset_0_0_0_1.5px_rgb(var(--ds-brand))]"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      {left}
      <textarea
        ref={ref}
        rows={1}
        value={value}
        maxLength={maxLength}
        aria-label={label}
        placeholder={label}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (!enterSends || e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing || window.matchMedia("(pointer: coarse)").matches) return;
          e.preventDefault();
          submit();
        }}
        className={cx(
          "min-w-0 flex-1 resize-none bg-transparent py-[11px] pr-1 text-[16px] leading-[22px] text-ds-ink !outline-none !ring-0 !ring-offset-0 placeholder:text-ds-ink2",
          left ? "pl-0.5" : "pl-4",
        )}
      />
      <button
        type="submit"
        aria-label="Yuborish"
        disabled={!ready || busy}
        className={cx("grid h-11 w-12 flex-none place-items-center rounded-full text-ds-brand-ink disabled:text-ds-ink2 disabled:opacity-60", FOCUS)}
      >
        <SendHorizontal size={22} fill="currentColor" aria-hidden="true" />
      </button>
    </form>
  );
}
