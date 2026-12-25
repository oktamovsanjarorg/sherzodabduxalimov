import { describe, expect, it } from "vitest";
import { contrast } from "./contrast";
import { COLORS, cssVars, type ColorToken } from "./tokens";

const WHITE = "#ffffff";
/** Matn 4,5:1 (AA), katta matn va chiziq (ball, ramka, ikonka) 3:1 */
const TEXT = 4.5;
const LARGE = 3;

type Pair = [fg: ColorToken | typeof WHITE, bg: ColorToken | typeof WHITE, min: number, where: string];
const PAIRS: Pair[] = [
  ["ink", "paper", TEXT, "asosiy matn kartada"],
  ["ink", "ground", TEXT, "asosiy matn sahifada"],
  ["ink2", "paper", TEXT, "ikkinchi matn kartada"],
  ["ink2", "ground", TEXT, "ikkinchi matn sahifada"],
  ["ink2", "well", TEXT, "yagona tabdagi tanlanmagan yozuv"],
  ["ink2", "mute", TEXT, "xira belgi"],
  ["brand-ink", "paper", TEXT, "havola"],
  ["brand-ink", "soft", TEXT, "ikkinchi tugma, yashil belgi"],
  [WHITE, "brand", TEXT, "asosiy tugma"],
  [WHITE, "deep", TEXT, "hero blok"],
  ["ink", "mine", TEXT, "oʻz xabari"],
  ["ink2", "mine", TEXT, "oʻz xabari vaqti"],
  ["on-deep", "deep", TEXT, "hero ichidagi ikkinchi matn"],
  ["pen", "paper", TEXT, "xato yozuvi"],
  ["pen", "pen-soft", TEXT, "qizil belgi"],
  ["pen-ink", "pen-soft", TEXT, "xato eslatmasi"],
  [WHITE, "pen-fill", LARGE, "kelmadi tugmasi, son belgisi (qalin)"],
  ["gold", "paper", TEXT, "ogohlantirish yozuvi"],
  ["gold", "gold-soft", TEXT, "daraja, sariq belgi"],
  ["gold-ink", "gold-soft", TEXT, "ogohlantirish eslatmasi"],
  ["pencil", "paper", TEXT, "AI taxmini yozuvi"],
  ["pencil", "ground", LARGE, "AI ramkasi sahifada"],
  ["siyoh", "paper", LARGE, "ustoz siyohi chizig'i"],
  ["siyoh", "track", LARGE, "mezon ustuni: to'la va bo'sh farqi"],
  ["pen", "pen-soft", LARGE, "zaif band ustuni"],
  ["brand-ink", "track", LARGE, "o'sish chizig'i: to'la va bo'sh farqi"],
];

const hex = (t: ColorToken | typeof WHITE, i: 0 | 1) => (t === WHITE ? WHITE : COLORS[t][i]);

describe("dizayn tokenlari: kontrast (WCAG AA)", () => {
  for (const [mode, i] of [
    ["yorug'", 0],
    ["tungi (.dark)", 1],
  ] as const) {
    for (const [fg, bg, min, where] of PAIRS) {
      it(`${mode}: ${fg} / ${bg} >= ${min} (${where})`, () => {
        expect(contrast(hex(fg, i), hex(bg, i))).toBeGreaterThanOrEqual(min);
      });
    }
  }

  it("yon menyu matni (panel, faqat yorug')", () => {
    expect(contrast(COLORS["side-ink"][0], COLORS.side[0])).toBeGreaterThanOrEqual(TEXT);
  });
});

describe("contrast()", () => {
  it("oq va qora 21:1, bir xil rang 1:1", () => {
    expect(contrast("#ffffff", "#000000")).toBeCloseTo(21, 5);
    expect(contrast("#2f7d5b", "#2f7d5b")).toBe(1);
  });
});

describe("cssVars()", () => {
  it("har token uchun 'r g b' o'zgaruvchi, ikkala rejimda", () => {
    const light = cssVars("light");
    const dark = cssVars("dark");
    expect(Object.keys(light)).toHaveLength(Object.keys(COLORS).length);
    expect(light["--ds-brand"]).toBe("47 125 91");
    expect(dark["--ds-ground"]).toBe("17 20 24");
  });
});
