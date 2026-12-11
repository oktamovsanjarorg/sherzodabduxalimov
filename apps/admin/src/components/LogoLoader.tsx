import { BOOT_INNER } from "@onatili/shared";
import { useState } from "react";

/** Yuklanish: logo. index.html'dagi ekranning davomi (harakat boshidan boshlanmaydi). Uslub: shared/brand.ts */
export function LogoLoader({ small = false, className = "" }: { small?: boolean; className?: string }) {
  const [delay] = useState(() => `${-Math.round(performance.now())}ms`);
  return (
    <div
      role="status"
      aria-label="Yuklanmoqda"
      className={`boot text-brand ${small ? "boot-small" : ""} ${className}`}
      style={{ "--boot-d": delay } as React.CSSProperties}
      dangerouslySetInnerHTML={{ __html: BOOT_INNER }}
    />
  );
}
