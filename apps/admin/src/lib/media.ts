import { useSyncExternalStore } from "react";

const media = (query: string) => {
  const subscribe = (cb: () => void) => {
    const mq = window.matchMedia(query);
    mq.addEventListener("change", cb);
    return () => mq.removeEventListener("change", cb);
  };
  return () => useSyncExternalStore(subscribe, () => window.matchMedia(query).matches);
};

/** Kompyuter koʻrinishi (yon menyu bor, Tailwind `md`): telefonda boshqa tarkib chiqadigan joylar uchun */
export const useIsDesktop = media("(min-width: 768px)");

/** Yon menyu yonida ikki ustun sigʻadi (Tailwind `lg`): roʻyxat jadval boʻladi */
export const useIsWide = media("(min-width: 1024px)");
