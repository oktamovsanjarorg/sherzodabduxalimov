/**
 * Redesign Tailwind preset'i: ikkala ilova (miniapp, admin) shundan foydalanadi.
 * Hamma narsa `ds` nomi ostida (bg-ds-paper, font-ds-serif, text-ds-h1, rounded-ds-card): eski ko'rinishning
 * klasslari (bg-brand, text-ink, font-sans) o'zgarmaydi. Eskisi R-15 da o'chiriladi.
 * Tungi rejim: [data-scheme="dark"] (Mini App, Telegram mavzusi) yoki .ds-dark (kit sahifasi).
 */
import plugin from "tailwindcss/plugin";
import type { Config } from "tailwindcss";
import { COLORS, cssVars, FONT_SIZE, FONTS, RADIUS } from "./tokens";

const colors = Object.fromEntries(Object.keys(COLORS).map((k) => [k, `rgb(var(--ds-${k}) / <alpha-value>)`]));

export const dsPreset = {
  content: [],
  theme: {
    extend: {
      colors: { ds: colors },
      fontFamily: { ds: [...FONTS.sans], "ds-serif": [...FONTS.serif] },
      fontSize: Object.fromEntries(Object.entries(FONT_SIZE).map(([k, [size, lineHeight]]) => [`ds-${k}`, [size, { lineHeight }]])),
      fontWeight: { 550: "550", 650: "650" },
      borderRadius: Object.fromEntries(Object.entries(RADIUS).map(([k, v]) => [`ds-${k}`, v])),
      minHeight: { "ds-tap": "44px", "ds-row": "58px", "ds-btn": "50px" },
    },
  },
  plugins: [
    plugin(({ addBase }) => {
      addBase({
        ":root": cssVars("light"),
        '[data-scheme="dark"], .ds-dark': cssVars("dark"),
      });
    }),
  ],
} satisfies Config;
