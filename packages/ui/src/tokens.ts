/**
 * Redesign dizayn tokenlari: yagona manba. Qiymatlar docs/redesign/mockups/ds.css dan (tavsifi: DESIGN.md).
 * Har rang [yorug', tungi]. Tungi qiymat faqat Mini App'da ishlaydi (Telegram mavzusi, [data-scheme="dark"]); panel faqat yorug'.
 * Kontrast: tokens.test.ts (WCAG AA). Yangi rang qo'shilsa, testdagi juftlarga ham qo'shing.
 */
export const COLORS = {
  /** Sahifa foni (ikkala ilovada bir xil) */
  ground: ["#e1eae3", "#111418"],
  /** Karta */
  paper: ["#fdfefd", "#1c2026"],
  ink: ["#1b2620", "#f1f3f5"],
  /** Ikkinchi darajali matn */
  ink2: ["#55615a", "#9ca3af"],
  line: ["#d5e0d8", "#2c333b"],
  /** Asosiy javob bloki, ustoz siyohi, logo */
  deep: ["#0d4a42", "#123d37"],
  /**
   * Ustoz siyohi: izoh chizig'i va mezon ustuni. Yorug'da deep; tungi rejimda deep fondan ajralmaydi (1,4:1),
   * shuning uchun maketdagidek (ilova-16) brand-ink
   */
  siyoh: ["#0d4a42", "#5fc8b2"],
  /** Tugma, "keldi" (oq matn bilan) */
  brand: ["#2f7d5b", "#1a7464"],
  /** Havola va yashil yozuv; o'sish chizig'i va qadamlar (tungi rejimda brand bo'sh ustundan ajralmaydi) */
  "brand-ink": ["#256a4c", "#5fc8b2"],
  /** Ajratilgan joy, ikkinchi tugma foni */
  soft: ["#e6efe8", "#232927"],
  /** Suhbatda oʻz xabari (ustoziniki paper) */
  mine: ["#d5ecdd", "#1b3a33"],
  /** Xato, zaif band, kelmadi, kechikkan to'lov */
  pen: ["#b3261e", "#f88888"],
  /** To'la qizil fon, ustida oq yozuv (son belgisi, "kelmadi"). Tungi rejimda pen ochroq (yozuv rangi), unda oq o'qilmaydi */
  "pen-fill": ["#b3261e", "#dc3c3c"],
  "pen-soft": ["#fbeceb", "#3a2222"],
  "pen-ink": ["#7c1d17", "#f8b4b4"],
  /** Sertifikat darajasi, ogohlantirish */
  gold: ["#7f5d1f", "#e9cf96"],
  "gold-soft": ["#f6eeda", "#2e2a1f"],
  "gold-ink": ["#5a4212", "#e9cf96"],
  /**
   * AI taxmini (qalam). Maketdagi #77837c oq fonda 3,9:1 edi: kichik yozuv ("AI taxmini" belgisi) uchun AA yetmaydi,
   * shuning uchun bir oz to'qroq (4,6:1), ko'zga farqi sezilmaydi
   */
  pencil: ["#6b7770", "#8c969f"],
  /** Kompyuterdagi yon menyu (panel faqat yorug') */
  side: ["#a9bfb0", "#a9bfb0"],
  "side-ink": ["#26342c", "#26342c"],
  /** Bo'sh ustun, chiziq osti, belgilanmagan kun */
  track: ["#dbe5de", "#2c333b"],
  /** Yagona tab foni, skeleton */
  well: ["#d3ded6", "#232927"],
  /** Xira belgi foni */
  mute: ["#edf1ee", "#262c33"],
  /** Placeholder va o'q belgisi (bezak, matn emas) */
  faint: ["#93a099", "#6b7480"],
  /** Hero (deep) ustidagi ikkinchi matn */
  "on-deep": ["#c4dcd4", "#c4dcd4"],
} as const satisfies Record<string, readonly [string, string]>;

export type ColorToken = keyof typeof COLORS;

export const RADIUS = { card: "18px", ctl: "12px", sheet: "22px", chip: "9px" } as const;

/** Shrift o'lchamlari: [o'lcham, qator balandligi]. DESIGN.md "Shrift" jadvali */
export const FONT_SIZE = {
  nav: ["11.5px", "1.2"],
  xs: ["12.5px", "1.3"],
  sm: ["13.5px", "1.4"],
  base: ["15px", "1.42"],
  h2: ["16px", "1.3"],
  note: ["16.5px", "1.45"],
  h1: ["27px", "1.14"],
  "h1-lg": ["31px", "1.14"],
  score: ["34px", "1"],
  "score-lg": ["54px", "1"],
} as const;

export const FONTS = {
  sans: ['"Onest"', "system-ui", "sans-serif"],
  serif: ['"Brygada 1918"', "Georgia", "serif"],
} as const;

/** "#rrggbb" -> "r g b" (Tailwind shaffoflik modifikatori uchun: bg-ds-ink/40) */
export function triplet(hex: string): string {
  const h = hex.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).join(" ");
}

/** CSS o'zgaruvchilari: { "--ds-ground": "225 234 227", ... } */
export function cssVars(mode: "light" | "dark"): Record<string, string> {
  const i = mode === "light" ? 0 : 1;
  return Object.fromEntries(Object.entries(COLORS).map(([k, v]) => [`--ds-${k}`, triplet(v[i])]));
}
