import { DocCamera as UiDocCamera } from "@onatili/ui/camera";
import { useEffect, useRef } from "react";
import { useBackButton } from "../lib/hooks";
import { enterImmersive, haptic, hapticResult } from "../lib/telegram";

// tailwind.config.js dagi spacing.safe-top va safe-bottom bilan bir xil
const SAFE = {
  top: "calc(var(--tg-safe-area-inset-top, 0px) + var(--tg-content-safe-area-inset-top, 0px))",
  bottom: "max(var(--tg-safe-area-inset-bottom, 0px), env(safe-area-inset-bottom, 0px))",
};
const accepted = () => hapticResult("success");

/** Hujjat kamerasi (packages/ui) Telegram ichida: «Orqaga» tugmasi yopadi, to'liq ekran, tebranish */
export function DocCamera(props: { max: number; onClose: (files: File[]) => void }) {
  const close = useRef<(() => void) | null>(null);
  useBackButton(() => close.current?.());
  // To'liq ekran: chiqishda avvalgi holatga qaytaruvchi funksiya qaytariladi
  useEffect(() => {
    return enterImmersive();
  }, []);
  return <UiDocCamera {...props} safe={SAFE} closeRef={close} onShoot={haptic} onAccept={accepted} />;
}
