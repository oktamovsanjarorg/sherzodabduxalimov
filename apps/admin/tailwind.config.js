import { themeColors, themePlugin, themeTextColors } from "./theme-palette.js";

/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  // Qorong'i rejim: <html data-theme="dark"> (src/lib/theme.ts). Ranglar o'zi almashadi, dark: kamdan-kam kerak
  darkMode: ["selector", '[data-theme="dark"]'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Manrope Variable"', "system-ui", "sans-serif"],
        display: ['"Fraunces Variable"', "Georgia", "serif"],
      },
      // Sayt bilan bir xil: qog'oz fon, to'q yashil, oltin urg'u. Qiymatlar va qorong'i variant: theme-palette.js
      colors: themeColors,
      textColor: themeTextColors,
    },
  },
  plugins: [themePlugin],
};
