import { dsPreset } from "../../packages/ui/src/tailwind-preset";
import { themeColors, themePlugin, themeTextColors } from "./theme-palette.js";

/** @type {import('tailwindcss').Config} */
export default {
  // Redesign tokenlari (packages/ui): faqat ds-* klasslar, eski ko'rinishga tegmaydi
  presets: [dsPreset],
  content: ["./index.html", "./src/**/*.{ts,tsx}", "../../packages/ui/src/**/*.{ts,tsx}"],
  // Qorong'i rejim: <html data-theme="dark"> (src/lib/theme.ts). Ranglar o'zi almashadi, dark: kamdan-kam kerak
  darkMode: ["selector", '[data-theme="dark"]'],
  theme: {
    extend: {
      fontFamily: {
        // Telefon/kompyuterning o'z shrifti (iPhone, Mac: SF), qolganlarida Inter — ilova "o'zinikidek" ko'rinsin
        sans: ["-apple-system", "BlinkMacSystemFont", '"Inter Variable"', '"Segoe UI"', "Roboto", "system-ui", "sans-serif"],
        display: ['"Fraunces Variable"', "Georgia", "serif"],
      },
      // Sayt bilan bir xil brend yashili. Qiymatlar va qorong'i variant: theme-palette.js
      colors: themeColors,
      textColor: themeTextColors,
      boxShadow: {
        // Yuzalar: ingichka halqa + yumshoq soya (qorong'i rejimda faqat halqa). Qiymatlar: index.css
        card: "var(--shadow-card)",
        raised: "var(--shadow-raised)",
        sheet: "var(--shadow-sheet)",
      },
      keyframes: {
        "fade-up": { from: { opacity: "0", transform: "translateY(6px)" }, to: { opacity: "1", transform: "none" } },
        "fade-in": { from: { opacity: "0" }, to: { opacity: "1" } },
        "sheet-up": { from: { transform: "translateY(100%)" }, to: { transform: "none" } },
        "pop-in": { from: { opacity: "0", transform: "scale(0.96) translateY(8px)" }, to: { opacity: "1", transform: "none" } },
        "drawer-in": { from: { transform: "translateX(-100%)" }, to: { transform: "none" } },
        "toast-in": { from: { opacity: "0", transform: "translateY(-12px) scale(0.96)" }, to: { opacity: "1", transform: "none" } },
      },
      // backwards: animatsiya tugagach transform qolmaydi (aks holda ichidagi fixed oynalar shu blokka "qamalib" qoladi)
      animation: {
        "fade-up": "fade-up 260ms cubic-bezier(0.2, 0.8, 0.2, 1) backwards",
        "fade-in": "fade-in 200ms ease-out backwards",
        "sheet-up": "sheet-up 340ms cubic-bezier(0.32, 0.72, 0, 1) backwards",
        "pop-in": "pop-in 240ms cubic-bezier(0.2, 0.8, 0.2, 1) backwards",
        "drawer-in": "drawer-in 260ms cubic-bezier(0.32, 0.72, 0, 1) backwards",
        "toast-in": "toast-in 320ms cubic-bezier(0.2, 0.9, 0.25, 1.2) backwards",
      },
    },
  },
  plugins: [themePlugin],
};
