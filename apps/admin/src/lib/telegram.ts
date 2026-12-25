import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";

/**
 * Admin panel Telegram Mini App ichida ham ochiladi (ustoz ilovani ochganda shu yerga o'tadi).
 * Bu holatda telegram-web-app.js yuklanadi (index.html), Telegram tepa paneli rangi moslanadi
 * va "Orqaga" tugmasi ishlaydi. Surish (scroll, swipe) Telegram'ning odatdagidek qoladi.
 */
export interface TgWebApp {
  platform: string;
  isFullscreen?: boolean;
  isVersionAtLeast(v: string): boolean;
  ready(): void;
  expand(): void;
  setHeaderColor(c: string): void;
  setBackgroundColor(c: string): void;
  setBottomBarColor?(c: string): void;
  requestFullscreen?(): void;
  downloadFile?(p: { url: string; file_name: string }, cb?: (accepted: boolean) => void): void;
  openLink?(url: string): void;
  openTelegramLink?(url: string): void;
  exitFullscreen?(): void;
  onEvent(e: "fullscreenChanged", cb: () => void): void;
  offEvent?(e: "fullscreenChanged", cb: () => void): void;
  BackButton: { show(): void; hide(): void; onClick(cb: () => void): void; offClick(cb: () => void): void };
}

export const tg = (): TgWebApp | undefined => {
  const w = (window as unknown as { Telegram?: { WebApp?: TgWebApp } }).Telegram?.WebApp;
  return w && w.platform && w.platform !== "unknown" ? w : undefined;
};
/** Telegram ichida ochilganmi: Mini App'ga (o'quvchi/ota-ona ko'rinishi) faqat shu yerdan o'tib bo'ladi */
export const inTelegram = () => !!tg();
const supports = (v: string) => tg()?.isVersionAtLeast(v) ?? false;

/**
 * index.html telegram-web-app.js ni fonda yuklaydi. Uni ko'pi bilan maxMs kutamiz: telegram.org javob bermasa
 * panel Telegram bezaklarisiz (tepa panel rangi, «Orqaga») bo'lsa ham ochiladi
 */
export function telegramReady(maxMs = 4000): Promise<void> {
  const script = (window as unknown as { __tgScript?: Promise<unknown> }).__tgScript;
  if (!script) return Promise.resolve();
  return Promise.race([script.then(() => undefined), new Promise<void>((r) => setTimeout(r, maxMs))]);
}

type ThemeColors = { navy: string; page: string; surface: string };

export function initTelegram() {
  const t = tg();
  if (!t) return;
  const root = document.documentElement;
  root.classList.add("in-telegram");
  const syncFullscreen = () => root.classList.toggle("tg-fullscreen", Boolean(t.isFullscreen));
  syncFullscreen();
  try {
    t.ready();
    t.expand();
    // Tepadagi Telegram paneli admin sarlavhasi bilan, fon sahifa bilan bir rangda (yorug'/qorong'i rejim o'zgarsa ham)
    window.addEventListener("onatili-theme", (e) => {
      const c = (e as CustomEvent<ThemeColors>).detail;
      if (supports("6.1")) {
        t.setHeaderColor(c.navy);
        t.setBackgroundColor(c.page);
      }
      if (supports("7.10")) t.setBottomBarColor?.(c.surface);
    });
    if (supports("8.0")) t.onEvent("fullscreenChanged", syncFullscreen);
  } catch {
    /* eski Telegram klienti */
  }
}

/**
 * Telegram'ning "Orqaga" tugmasi: bosh sahifadan boshqa joyda ko'rinadi va bir qadam orqaga qaytaradi.
 * close berilsa (masalan, ☰ panel ochiq): tugma faqat shuni yopadi
 */
export function useTelegramBackButton(close?: () => void) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    const t = tg();
    if (!t || !supports("6.1")) return;
    const back = close ?? (() => (window.history.length > 1 ? navigate(-1) : navigate("/")));
    if (pathname === "/" && !close) {
      t.BackButton.hide();
      return;
    }
    t.BackButton.show();
    t.BackButton.onClick(back);
    return () => t.BackButton.offClick(back);
  }, [pathname, navigate, close]);
}
