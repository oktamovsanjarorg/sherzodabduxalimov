import { useCallback, useEffect, useRef } from "react";

/** Oxiriga shuncha px qolgan boʻlsa ham «oxirida turibdi» hisoblanadi */
const NEAR = 80;

/** Sahifani koʻpi bilan qancha surish mumkin */
const maxScroll = () => document.documentElement.scrollHeight - window.innerHeight;

/**
 * Suhbat oxirida turgan odam oxirgi xabarni koʻrib tursin: yangi xabar, kech yuklangan rasm, klaviatura ochilishi
 * sahifani yana oxiriga suradi. Yuqoriga surib eski xabarni oʻqiyotgan odam joyidan qoʻzgʻatilmaydi.
 * `box` — xabarlar bloki; `toEnd` — majburan oxiriga (oʻzi xabar yuborganda, yozishni boshlaganda).
 */
export function useStickToEnd<T extends HTMLElement>() {
  const box = useRef<T>(null);
  const pinned = useRef(true);
  const max = useRef(0);
  const follow = useCallback(() => {
    max.current = maxScroll();
    if (pinned.current) window.scrollTo(0, document.documentElement.scrollHeight);
  }, []);
  const toEnd = useCallback(() => {
    pinned.current = true;
    follow();
  }, [follow]);
  useEffect(() => {
    const onScroll = () => {
      // Balandlik hozirgina oʻzgargan (rasm keldi, klaviatura chiqdi): bu surilish odamniki emas, brauzerniki
      if (maxScroll() !== max.current) follow();
      else pinned.current = max.current - window.scrollY < NEAR;
    };
    const sizes = new ResizeObserver(follow);
    if (box.current) sizes.observe(box.current);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", follow);
    // iPhone: klaviatura faqat koʻrinadigan qismni (visualViewport) qisqartiradi
    window.visualViewport?.addEventListener("resize", follow);
    return () => {
      sizes.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", follow);
      window.visualViewport?.removeEventListener("resize", follow);
    };
  }, [follow]);
  return { box, follow, toEnd };
}
