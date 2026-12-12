import { type ComponentType, lazy } from "react";

// Mini App bilan bir domenda ochilganda uning "chunk-reload" belgisi bilan aralashmasin
const RELOAD_KEY = "admin-chunk-reload";
const queue: (() => Promise<unknown>)[] = [];

/**
 * Sahifani alohida bo'lak (chunk) sifatida yuklaydi. Yangi versiya chiqqanda eski bo'lak fayllari serverdan o'chadi:
 * ochiq turgan eski panel ularni topolmasa, bir marta sahifani yangilaymiz.
 */
export function page<M extends Record<string, unknown>>(load: () => Promise<M>, name: keyof M) {
  queue.push(load);
  return lazy(() =>
    load().then(
      (m) => {
        sessionStorage.removeItem(RELOAD_KEY);
        return { default: m[name] as ComponentType };
      },
      (e: unknown) => {
        if (!sessionStorage.getItem(RELOAD_KEY)) {
          sessionStorage.setItem(RELOAD_KEY, "1");
          location.reload();
          return new Promise<never>(() => {});
        }
        throw e;
      },
    ),
  );
}

/** Birinchi ekran chiqqach qolgan bo'limlar navbat bilan oldindan yuklanadi: menyuda bosilganda kutish bo'lmaydi */
export async function preloadPages() {
  await new Promise((r) => setTimeout(r, 2500));
  for (const load of queue.splice(0)) {
    try {
      await load();
    } catch {
      return; // internet uzildi yoki yangi versiya chiqdi: sahifa ochilganda qayta urinadi
    }
  }
}
