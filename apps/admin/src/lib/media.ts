import { useSyncExternalStore } from "react";

const DESKTOP = "(min-width: 768px)";
const subscribe = (cb: () => void) => {
  const mq = window.matchMedia(DESKTOP);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

/** Kompyuter koʻrinishi (yon menyu bor, Tailwind `md`): telefonda boshqa tarkib chiqadigan joylar uchun */
export const useIsDesktop = () => useSyncExternalStore(subscribe, () => window.matchMedia(DESKTOP).matches);
