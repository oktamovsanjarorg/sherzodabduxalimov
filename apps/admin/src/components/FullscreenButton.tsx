import { Maximize2, Minimize2 } from "lucide-react";
import { useFullscreen } from "../lib/fullscreen";

/** Kompyuter: oynani kattalashtirish yoki asliga qaytarish. Telefonda chiqmaydi */
export function FullscreenButton({ className = "" }: { className?: string }) {
  const { on, available, toggle } = useFullscreen();
  if (!available) return null;
  const label = on ? "Kichraytirish" : "Kattalashtirish";
  const Icon = on ? Minimize2 : Maximize2;
  return (
    <button
      type="button"
      className={`grid place-items-center rounded-lg text-ink-2 hover:bg-surface-3/70 hover:text-ink ${className}`}
      onClick={toggle}
      title={`${label} (F11)`}
      aria-label={label}
    >
      <Icon size={18} />
    </button>
  );
}
