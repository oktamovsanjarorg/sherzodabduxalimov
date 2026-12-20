/**
 * Ranglar src/index.css'dagi --c-* o'zgaruvchilaridan olinadi ("r g b" formatida), kunduzgi/tungi rejim: src/lib/telegram.ts.
 * Bu yondashuv shaffoflik modifikatorlarini (bg-hint/15) har qanday webview'da ishlatish imkonini beradi.
 */
import { dsPreset } from "../../packages/ui/src/tailwind-preset";

const c = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
export default {
  // Redesign tokenlari (packages/ui): faqat ds-* klasslar, eski ko'rinishga tegmaydi
  presets: [dsPreset],
  content: ["./index.html", "./src/**/*.{ts,tsx}", "../../packages/ui/src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Manrope Variable"', "system-ui", "sans-serif"],
        display: ['"Fraunces Variable"', "Georgia", "serif"],
      },
      colors: {
        bg: c("bg"),
        surface: c("surface"),
        section: c("section"),
        text: c("text"),
        hint: c("hint"),
        link: c("link"),
        danger: c("danger"),
        // Brend ranglari ham o'zgaruvchida: tungi rejimda (data-scheme="dark") ochroq variant, index.css
        brand: { DEFAULT: c("brand"), soft: "rgb(var(--c-brand) / var(--brand-soft-alpha))" },
        gold: c("gold"),
        success: c("success"),
      },
      // Yozuv va belgilar uchun: tungi rejimda tugma fonidan ochroq
      textColor: { brand: c("brand-text"), danger: c("danger-text"), success: c("success-text") },
      borderRadius: { card: "16px" },
      spacing: {
        // Telegram to'liq ekran rejimida tizim paneli va Telegram tugmalari egallagan joy
        "safe-top": "calc(var(--tg-safe-area-inset-top, 0px) + var(--tg-content-safe-area-inset-top, 0px))",
        "safe-bottom": "max(var(--tg-safe-area-inset-bottom, 0px), env(safe-area-inset-bottom, 0px))",
      },
    },
  },
  plugins: [],
};
