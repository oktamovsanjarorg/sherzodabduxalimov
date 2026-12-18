import { lazy } from "react";

/**
 * Sahifani alohida bo'lak (chunk) sifatida yuklaydi. Yangi versiya chiqqanda eski bo'lak fayllari
 * serverdan o'chadi: ochiq turgan eski ilova ularni topolmasa, bir marta sahifani yangilaymiz.
 */
export function page<M extends Record<string, unknown>>(load: () => Promise<M>, name: keyof M) {
  return lazy(() =>
    load().then(
      (m) => {
        sessionStorage.removeItem("chunk-reload");
        return { default: m[name] as React.ComponentType };
      },
      (e: unknown) => {
        if (!sessionStorage.getItem("chunk-reload")) {
          sessionStorage.setItem("chunk-reload", "1");
          location.reload();
          return new Promise<never>(() => {});
        }
        throw e;
      },
    ),
  );
}
