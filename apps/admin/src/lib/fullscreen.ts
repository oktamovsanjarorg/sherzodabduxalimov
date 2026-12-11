import { useEffect, useSyncExternalStore } from "react";
import { tg, type TgWebApp } from "./telegram";

/** Telegram'ning kompyuter ilovalari. Telefonda oyna baribir butun ekran, Telegram Web'da esa brauzer ruxsat bermaydi */
const DESKTOP = /^(tdesktop|macos|unigram)$/;
const desktopTg = (): TgWebApp | undefined => {
  const t = tg();
  return t && DESKTOP.test(t.platform) && t.isVersionAtLeast("8.0") ? t : undefined;
};

function subscribe(cb: () => void) {
  const t = desktopTg();
  t?.onEvent("fullscreenChanged", cb);
  document.addEventListener("fullscreenchange", cb);
  return () => {
    t?.offEvent?.("fullscreenChanged", cb);
    document.removeEventListener("fullscreenchange", cb);
  };
}
const isOn = () => Boolean(desktopTg()?.isFullscreen) || !!document.fullscreenElement;

function toggle() {
  const t = desktopTg();
  if (t) return t.isFullscreen ? t.exitFullscreen?.() : t.requestFullscreen?.();
  // Oddiy brauzer: rad etsa (ruxsat yo'q) oyna o'z holida qoladi
  void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => undefined);
}

/** Kompyuterda oynani kattalashtirish/kichraytirish. Ilova buni o'zi hech qachon qilmaydi: faqat tugma yoki F11 (ustoz qarori, 2026-12-11) */
export function useFullscreen() {
  const on = useSyncExternalStore(subscribe, isOn);
  const available = tg() ? !!desktopTg() : document.fullscreenEnabled && window.matchMedia("(pointer: fine)").matches;
  return { on, available, toggle };
}

/** F11 Telegram oynasida (brauzerda F11 o'zi ishlaydi). Butun panelda bir marta, Layout'da chaqiriladi */
export function useFullscreenKey() {
  useEffect(() => {
    if (!desktopTg()) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "F11" || e.repeat) return;
      e.preventDefault();
      toggle();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
