import { COLORS } from "@onatili/ui";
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
  onEvent(e: "fullscreenChanged" | "themeChanged", cb: () => void): void;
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

const [PAGE] = COLORS.ground;
/** PAGE'dan bitta birlikka farqli, ko'zga bir xil: skript bir xil rangni ikkinchi marta yubormaydi, shunda majburan yuboriladi */
const NEAR = `${PAGE.slice(0, -1)}${PAGE.endsWith("2") ? "3" : "2"}`;

/**
 * Telegram'ning o'z qismlari (soat qatori, tepa va pastki panel) sahifa fonida. Soat va batareya yozuvining rangini Telegram
 * tepa panel rangidan tanlaydi: och fonda to'q yozuv chiqadi. Tartibi Ustoz platformasidagidek: fon, tepa, past.
 */
function paint(t: TgWebApp, force = false) {
  try {
    if (supports("6.1")) t.setBackgroundColor(PAGE);
    if (supports("6.9")) {
      if (force) t.setHeaderColor(NEAR);
      t.setHeaderColor(PAGE);
    }
    if (supports("7.10")) t.setBottomBarColor?.(PAGE);
  } catch {
    /* eski Telegram klienti */
  }
}
/** Ochilish animatsiyasi tugagach */
const REPAINT_MS = 600;

export function initTelegram() {
  const t = tg();
  if (!t) return;
  const root = document.documentElement;
  root.classList.add("in-telegram");
  const syncFullscreen = () => {
    root.classList.toggle("tg-fullscreen", Boolean(t.isFullscreen));
    paint(t, true);
  };
  root.classList.toggle("tg-fullscreen", Boolean(t.isFullscreen));
  try {
    t.ready();
    t.expand();
    // Skript yuklanishi bilan Telegram mavzusining rangini o'zi yuboradi (tungi mavzuda: to'q panel, oq soat), bizniki shu
    // zahoti ortidan ketadi. Samsung'da soat yozuvi oqligicha qolgan edi (2026-12-25): shuning uchun oyna o'rnashgach,
    // to'liq ekran va mavzu o'zgarganda qayta yuboriladi
    paint(t);
    setTimeout(() => paint(t, true), REPAINT_MS);
    t.onEvent("themeChanged", () => paint(t, true));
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
