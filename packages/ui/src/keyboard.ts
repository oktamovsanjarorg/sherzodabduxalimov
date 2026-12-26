import { useEffect } from "react";

/** Klaviatura bundan past boʻlmaydi: brauzer paneli yoki Telegram sarlavhasi oʻzgarishi klaviatura deb olinmasin */
const MIN_KEYBOARD = 120;
const NOT_TYPING = /^(button|checkbox|color|file|image|radio|range|reset|submit)$/;

const isTyping = () => {
  const el = document.activeElement;
  if (el instanceof HTMLInputElement) return !NOT_TYPING.test(el.type);
  return el instanceof HTMLTextAreaElement || (el instanceof HTMLElement && el.isContentEditable);
};

/**
 * Klaviatura ochiqligini aniqlaydi. `full` — shu kenglikda koʻrilgan eng katta balandlik. Yopilishi faqat balandlik
 * qaytganda: «Saqlash» bosilganda fokus oldin ketadi, menyu shu lahzada chiqsa tugma barmoq ostidan siljib ketardi.
 */
export function keyboardTracker() {
  let width = 0;
  let full = 0;
  let open = false;
  return (now: { width: number; height: number; typing: boolean }): boolean => {
    if (now.width !== width) {
      width = now.width;
      full = 0;
    }
    full = Math.max(full, now.height);
    open = full - now.height > MIN_KEYBOARD && (now.typing || open);
    return open;
  };
}

/** `<html data-keyboard>`: ekran klaviaturasi ochiq. Pastki menyu yashirinadi, `--tabbar-h` nolga tushadi (tailwind-preset.ts) */
export function useKeyboardFlag() {
  useEffect(() => {
    const root = document.documentElement;
    const vv = window.visualViewport;
    const track = keyboardTracker();
    const sync = () => {
      // Barmoq bilan kattalashtirilganda visualViewport kichrayadi: masshtab bilan tuzatiladi
      const height = vv ? vv.height * vv.scale : window.innerHeight;
      root.toggleAttribute("data-keyboard", track({ width: root.clientWidth, height, typing: isTyping() }));
    };
    sync();
    vv?.addEventListener("resize", sync);
    window.addEventListener("resize", sync);
    document.addEventListener("focusin", sync);
    return () => {
      vv?.removeEventListener("resize", sync);
      window.removeEventListener("resize", sync);
      document.removeEventListener("focusin", sync);
      root.removeAttribute("data-keyboard");
    };
  }, []);
}
