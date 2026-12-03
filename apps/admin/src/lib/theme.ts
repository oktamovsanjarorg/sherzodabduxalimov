import { useSyncExternalStore } from "react";

/**
 * Yorug' / qorong'i rejim. «Avto»: Telegram ichida Telegram mavzusi, brauzerda telefon/kompyuter sozlamasi.
 * Tanlov shu qurilmada saqlanadi. Birinchi chizishdan oldin index.html dagi skript ham shu qoidani qo'llaydi (oq chaqnash bo'lmasin).
 */
export type ThemePref = "auto" | "light" | "dark";
export const THEME_KEY = "onatili-admin-theme";

type TgTheme = { colorScheme?: "light" | "dark"; platform?: string; onEvent?(e: "themeChanged", cb: () => void): void };
const tg = (): TgTheme | undefined => {
  const w = (window as unknown as { Telegram?: { WebApp?: TgTheme } }).Telegram?.WebApp;
  return w && w.platform && w.platform !== "unknown" ? w : undefined;
};
const media = () => window.matchMedia?.("(prefers-color-scheme: dark)");

export function loadPref(): ThemePref {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === "light" || v === "dark" ? v : "auto";
  } catch {
    return "auto";
  }
}

export function resolve(pref: ThemePref): "light" | "dark" {
  if (pref !== "auto") return pref;
  const t = tg()?.colorScheme;
  if (t) return t;
  return media()?.matches ? "dark" : "light";
}

const listeners = new Set<() => void>();
let current = loadPref();

function apply() {
  const root = document.documentElement;
  const mode = resolve(current);
  root.dataset.theme = mode;
  const css = getComputedStyle(root);
  const color = (name: string) => `rgb(${css.getPropertyValue(`--c-${name}`).trim().split(/\s+/).join(",")})`;
  // Brauzer/Telegram tepa paneli sahifa foni bilan bir rangda: ilova ekranning o'zidek ko'rinadi
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", color("page"));
  window.dispatchEvent(new CustomEvent("onatili-theme", { detail: { navy: color("page"), page: color("page"), surface: color("surface") } }));
  listeners.forEach((l) => l());
}

export function setPref(pref: ThemePref) {
  current = pref;
  try {
    if (pref === "auto") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, pref);
  } catch {
    /* maxfiy rejim: faqat shu sessiya */
  }
  apply();
}

/** Ilova ochilganda: rejimni qo'llaydi va «Avto»da tizim/Telegram mavzusi o'zgarishini kuzatadi */
export function initTheme() {
  apply();
  const onSystem = () => current === "auto" && apply();
  media()?.addEventListener?.("change", onSystem);
  tg()?.onEvent?.("themeChanged", onSystem);
}

export function useTheme() {
  const pref = useSyncExternalStore(
    (cb) => (listeners.add(cb), () => listeners.delete(cb)),
    () => current,
  );
  return { pref, mode: resolve(pref), setPref };
}
