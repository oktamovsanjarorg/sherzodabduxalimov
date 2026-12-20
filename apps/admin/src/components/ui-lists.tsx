import { Search, X } from "lucide-react";
import type { ReactNode } from "react";
import { Empty } from "./ui";

/**
 * Sahifaning asosiy ko'rinishlarini almashtirish (masalan: Kunlik / Oylik, Umumiy / To'lovlar tahlili).
 * Ro'yxatni saralash uchun Chips ishlatiladi — admin panel bo'ylab bitta qoida.
 */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className = "",
}: {
  value: T;
  onChange: (v: T) => void;
  options: readonly (readonly [T, ReactNode])[];
  className?: string;
}) {
  return (
    <div className={`no-scrollbar hscroll max-w-full overflow-x-auto ${className}`}>
      {/* iOS segment almashtirgichi: kulrang yo'lak, tanlangani oq "tabletka" */}
      <div className="inline-flex rounded-xl bg-ink/[0.06] p-[3px] text-sm font-semibold dark:bg-white/[0.07]">
        {options.map(([k, l]) => (
          <button
            key={k}
            type="button"
            ref={
              value === k
                ? (el) => {
                    // Qaytarilmaydi: scrollIntoView Promise qaytarsa React 19 uni ref tozalovchisi deb chaqiradi
                    el?.scrollIntoView({ block: "nearest", inline: "nearest" });
                  }
                : undefined
            }
            onClick={() => onChange(k)}
            className={`h-9 whitespace-nowrap rounded-[10px] px-3.5 transition-all duration-200 sm:h-8 ${
              value === k ? "bg-surface text-ink shadow-[0_1px_3px_rgb(0_0_0/0.12),0_0_0_0.5px_rgb(0_0_0/0.04)] dark:bg-surface-4" : "text-ink-3 hover:text-ink"
            }`}
          >
            {l}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Ro'yxat filtri: yumaloq tugmalar (guruh, holat, tur) */
export function Chips<T extends string>({
  value,
  onChange,
  options,
  className = "",
}: {
  value: T;
  onChange: (v: T) => void;
  options: readonly (readonly [T, ReactNode])[];
  className?: string;
}) {
  return (
    <div className={`no-scrollbar hscroll flex gap-2 overflow-x-auto pb-1 ${className}`}>
      {options.map(([k, l]) => (
        <button
          key={k}
          type="button"
          onClick={() => onChange(k)}
          className={`h-9 shrink-0 whitespace-nowrap rounded-full px-4 text-sm font-semibold transition duration-150 active:scale-95 sm:h-8 sm:px-3.5 ${
            value === k ? "bg-brand text-white shadow-sm" : "bg-surface text-ink-2 shadow-card hover:text-ink"
          }`}
        >
          {l}
        </button>
      ))}
    </div>
  );
}

/** Ro'yxat ustidagi qidiruv maydoni (tozalash tugmasi bilan) */
export function SearchBox({
  value,
  onChange,
  placeholder = "Ism, @username yoki telefon",
  className = "",
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className={`relative w-full sm:w-80 ${className}`}>
      <Search size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-4" />
      <input
        type="text"
        role="searchbox"
        inputMode="search"
        enterKeyHint="search"
        autoComplete="off"
        className="input border-transparent bg-ink/[0.055] pl-9 pr-9 hover:border-transparent focus:bg-surface dark:bg-white/[0.07]"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          className="absolute right-1 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center text-ink-4 hover:text-ink"
          aria-label="Tozalash"
        >
          <X size={15} />
        </button>
      )}
    </div>
  );
}

/** Qidiruv natijasi bo'sh bo'lganda */
export function NoMatch({ q, onClear }: { q: string; onClear: () => void }) {
  return (
    <Empty
      title="Hech narsa topilmadi"
      hint={`«${q.trim()}» boʻyicha natija yoʻq`}
      action={
        <button className="btn-secondary btn-sm" onClick={onClear}>
          Qidiruvni tozalash
        </button>
      }
    />
  );
}
