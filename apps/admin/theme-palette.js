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

/**
 * Ilovaning o'z ranglari: [yorug', qorong'i]. Yorug': yashilga mos shalfey (kulrang-yashil) fon — sezilarli, lekin yumshoq
 * (birinchi #e9efe9 juda och edi, foydalanuvchi sezmadi, 2026-12-06),
 * deyarli oq yuzalar, yumshoq yashil urg'u (foydalanuvchi tanlovi, 2026-12-05). Admin faqat yorug' rejimda; qorong'i ustun Mini App bilan umumiy uslub uchun qoladi
 */
const OWN = {
  // Sahifa foni: dizayn tizimidagi --ground bilan bir xil (packages/ui tokens, DESIGN.md)
  page: ["#e1eae3", "#0a0c0b"],
  surface: ["#fbfdfb", "#151918"],
  // Yon panel: yumshoq shalfey yashil — fon bilan bir oilada, sahifadan to'qroq; matn kontrasti ink-2 da 5.5:1.
  // To'q #91af9f bachkana, tosh/kulrang yoqmadi; foydalanuvchi 4 yashil variantdan shuni tanladi (2026-12-07)
  sidebar: ["#a9bfb0", "#151918"],
  "surface-2": ["#f1f6f2", "#1a1f1d"],
  "surface-3": ["#dde8e0", "#222826"],
  "surface-4": ["#cfddd3", "#2c3330"],
  line: ["#d3e0d6", "#242a28"],
  "line-strong": ["#b9cbbe", "#363e3b"],
  // Matn: ink 1 asosiy ... 5 eng xira (oq va qorong'i fonda ham 4.5:1 dan yuqori, ink-5 bezak uchun)
  ink: ["#1f2a24", "#f0f3f1"],
  "ink-2": ["#34403a", "#d1d8d4"],
  "ink-3": ["#56625b", "#a2aca7"],
  "ink-4": ["#57635c", "#929d98"],
  "ink-5": ["#bcc7bd", "#46504c"],
  // Brend: fon (tugma, oq matn bilan) va matn uchun alohida
  brand: ["#2f7d5b", "#13806e"],
  "brand-fg": ["#276a4d", "#6fd4c1"],
  "brand-dark": ["#215a41", "#0f6a5b"],
  "brand-dark-fg": ["#215a41", "#93e0d2"],
  // Tanlangan/ajratilgan joy foni: neytral kulrang (yashil faqat urg'u: tugma, ikonka, havola)
  "brand-soft": ["#e1ebe3", "#232927"],
  // Brend to'q yashili (kirish sahifasi va logotip foni)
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
  sidebar: v("c-sidebar"),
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
