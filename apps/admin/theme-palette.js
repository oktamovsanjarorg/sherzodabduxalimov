/**
 * Yorug' va qorong'i rejim ranglari. Har rang CSS o'zgaruvchida ("r g b"), shuning uchun komponentlardagi
 * klasslar (bg-red-50, text-amber-800, text-ink-3...) o'zgarmaydi: rejim <html data-theme="dark"> bilan almashadi.
 *
 * Fon (bg, border, ring) va matn (text) o'zgaruvchilari ALOHIDA: qorong'i rejimda och fon to'q tusga,
 * to'q matn och tusga o'tadi, tugma va belgi (500-700 fon, oq matn) esa o'zgarmaydi.
 */
import colors from "tailwindcss/colors";

const FAMILIES = ["red", "orange", "amber", "yellow", "green", "emerald", "teal", "sky", "blue", "violet", "slate", "gray"];
const SHADES = ["50", "100", "200", "300", "400", "500", "600", "700", "800", "900", "950"];

const rgb = (hex) => [0, 2, 4].map((i) => parseInt(hex.replace("#", "").slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((x, i) => Math.round(x * t + b[i] * (1 - t)));
const triplet = (c) => (typeof c === "string" ? rgb(c) : c).join(" ");

/** Ilovaning o'z ranglari: [yorug', qorong'i] */
const OWN = {
  page: ["#f6f3ec", "#0f1715"],
  surface: ["#fffdf8", "#16201d"],
  "surface-2": ["#f6f3ec", "#1b2622"],
  "surface-3": ["#efe9dc", "#22302b"],
  "surface-4": ["#e4dccb", "#2c3b36"],
  line: ["#e4dccb", "#2a3632"],
  "line-strong": ["#cfc6b3", "#3a4843"],
  // Matn: ink 1 asosiy ... 5 eng xira (qorong'i fonda ham 4.5:1 dan yuqori, ink-5 bezak uchun)
  ink: ["#15201d", "#e8ece9"],
  "ink-2": ["#2c3a36", "#cdd5d1"],
  "ink-3": ["#5b6662", "#a3aea9"],
  "ink-4": ["#656e6a", "#949f9a"],
  "ink-5": ["#c4bbb0", "#4a5551"],
  // Brend: fon (tugma, oq matn bilan) va matn uchun alohida
  brand: ["#0f5c52", "#14786b"],
  "brand-fg": ["#0f5c52", "#6cc7b7"],
  "brand-dark": ["#0a3a34", "#0f5c52"],
  "brand-dark-fg": ["#0a3a34", "#8fd9cc"],
  "brand-soft": ["#e5f0ec", "#173a34"],
  // Sarlavha va sidebar har ikki rejimda ham to'q yashil
  navy: ["#0b3b36", "#0a2925"],
  "navy-light": ["#14564d", "#123d37"],
  "navy-line": ["#1d6a5e", "#1b4c45"],
  mist: ["#d7e6e1", "#d7e6e1"],
  gold: ["#7f5d1d", "#7f5d1d"],
  "gold-fg": ["#7f5d1d", "#e0bd73"],
  "gold-hi": ["#e9cf96", "#e9cf96"],
};

const SURFACE_DARK = rgb(OWN.surface[1]);
// Qorong'i fon: och tus (50-400) to'q tusga, sahifa foniga aralashtirib
const DARK_BG = { 50: ["900", 0.3], 100: ["900", 0.5], 200: ["800", 0.65], 300: ["700", 1], 400: ["600", 1] };
// Qorong'i matn: to'q tus (300-950) och tusga
const DARK_FG = { 300: "200", 400: "300", 500: "400", 600: "400", 700: "300", 800: "200", 900: "100", 950: "50" };

function vars() {
  const light = {};
  const dark = {};
  for (const [k, [l, d]] of Object.entries(OWN)) {
    light[`--c-${k}`] = triplet(l);
    dark[`--c-${k}`] = triplet(d);
  }
  for (const f of FAMILIES)
    for (const n of SHADES) {
      const base = triplet(colors[f][n]);
      light[`--bg-${f}-${n}`] = base;
      light[`--fg-${f}-${n}`] = base;
      const [from, t] = DARK_BG[n] ?? [n, 1];
      dark[`--bg-${f}-${n}`] = triplet(mix(rgb(colors[f][from]), SURFACE_DARK, t));
      dark[`--fg-${f}-${n}`] = triplet(colors[f][DARK_FG[n] ?? n]);
    }
  return { light, dark };
}

const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;
const family = (prefix) => Object.fromEntries(FAMILIES.map((f) => [f, Object.fromEntries(SHADES.map((n) => [n, v(`${prefix}-${f}-${n}`)]))]));

/** Fon, chegara, halqa va boshqalar uchun */
export const themeColors = {
  ...family("bg"),
  brand: { DEFAULT: v("c-brand"), dark: v("c-brand-dark"), light: v("c-brand"), soft: v("c-brand-soft") },
  navy: { DEFAULT: v("c-navy"), light: v("c-navy-light"), line: v("c-navy-line") },
  gold: { DEFAULT: v("c-gold"), hi: v("c-gold-hi") },
  mist: v("c-mist"),
  page: v("c-page"),
  surface: { DEFAULT: v("c-surface"), 2: v("c-surface-2"), 3: v("c-surface-3"), 4: v("c-surface-4") },
  ink: { DEFAULT: v("c-ink"), 2: v("c-ink-2"), 3: v("c-ink-3"), 4: v("c-ink-4"), 5: v("c-ink-5") },
  line: { DEFAULT: v("c-line"), strong: v("c-line-strong") },
};

/** Faqat matn uchun: qorong'i fonda o'qiladigan variantlar */
export const themeTextColors = {
  ...family("fg"),
  brand: { DEFAULT: v("c-brand-fg"), dark: v("c-brand-dark-fg"), light: v("c-brand-fg"), soft: v("c-brand-soft") },
  gold: { DEFAULT: v("c-gold-fg"), hi: v("c-gold-hi") },
};

/** :root va [data-theme="dark"] o'zgaruvchilari */
export function themePlugin({ addBase }) {
  const { light, dark } = vars();
  addBase({ ":root": { ...light, colorScheme: "light" }, '[data-theme="dark"]': { ...dark, colorScheme: "dark" } });
}
