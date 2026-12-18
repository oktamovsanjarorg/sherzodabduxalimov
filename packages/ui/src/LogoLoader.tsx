import { BOOT_INNER, BOOT_SCREEN } from "@onatili/shared";
import { useState } from "react";

/**
 * Yuklanish: logo. index.html'dagi ekranning davomi (harakat boshidan boshlanmaydi). Uslub: shared/brand.ts
 * screen: butun ekran, rangi ham index.html'dagi bilan bir xil, uzoq kutilsa «Qayta yuklash» chiqadi
 */
export function LogoLoader({ small = false, screen = false, className = "" }: { small?: boolean; screen?: boolean; className?: string }) {
  const [delay] = useState(() => `${-Math.round(performance.now())}ms`);
  return (
    <div
      role="status"
      aria-label="Yuklanmoqda"
      className={`boot ${screen ? "boot-screen" : "text-brand"} ${small ? "boot-small" : ""} ${className}`}
      style={{ "--boot-d": delay } as React.CSSProperties}
      dangerouslySetInnerHTML={{ __html: screen ? BOOT_SCREEN : BOOT_INNER }}
    />
  );
}
