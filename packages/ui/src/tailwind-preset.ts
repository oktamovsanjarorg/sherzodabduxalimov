/**
 * Redesign Tailwind preset'i: ikkala ilova (miniapp, admin) shundan foydalanadi.
 * Hamma narsa `ds` nomi ostida (bg-ds-paper, font-ds-serif, text-ds-h1, rounded-ds-card): eski ko'rinishning
 * klasslari (bg-brand, text-ink, font-sans) o'zgarmaydi. Eskisi R-15 da o'chiriladi.
 * Tungi rejim: [data-scheme="dark"] (Mini App, Telegram mavzusi) yoki .ds-dark (kit sahifasi).
 */
import plugin from "tailwindcss/plugin";
import type { Config } from "tailwindcss";
import { COLORS, cssVars, FONT_SIZE, FONTS, RADIUS } from "./tokens";

/**
 * Suzuvchi pastki menyu (BottomNav): oʻzi, ostidagi boʻshliq va birgalikda egallagan balandligi. Sahifa oxiri va qotirilgan
 * tugmalar («Saqlash») `--tabbar-h` dan yuqorida turadi, xavfsiz chet (iPhone chizigʻi) shu ichida.
 * `--tabbar-hidden`: Telegram baʼzi telefonlarda sahifani koʻrinadigan joydan baland ochadi (Samsung), farqi qoʻshiladi.
 */
const TABBAR = {
  "--tabbar-box": "68px",
  "--tabbar-hidden": "max(0px, calc(100vh - var(--tg-viewport-stable-height, 100vh)))",
  "--tabbar-gap": "calc(max(12px, env(safe-area-inset-bottom, 0px), var(--tg-safe-area-inset-bottom, 0px)) + var(--tabbar-hidden))",
  "--tabbar-h": "calc(var(--tabbar-box) + var(--tabbar-gap))",
  "--tabbar-shadow": "0 1px 3px rgb(14 28 22 / 0.12), 0 8px 24px rgb(14 28 22 / 0.24)",
};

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
        ":root": { ...cssVars("light"), ...TABBAR },
        ":root[data-keyboard]": { "--tabbar-h": "0px" },
        '[data-scheme="dark"], .ds-dark': { ...cssVars("dark"), "--tabbar-shadow": "0 0 0 1px rgb(255 255 255 / 0.07), 0 8px 26px rgb(0 0 0 / 0.55)" },
      });
    }),
  ],
} satisfies Config;
