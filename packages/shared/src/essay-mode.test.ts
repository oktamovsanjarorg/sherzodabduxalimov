import { describe, expect, it } from "vitest";
import { chooseEssayMode, essayModeOptions } from "./essay-mode";
import type { EssayConfig } from "./essay-types";

const cfg = (over: Partial<EssayConfig> = {}): EssayConfig => ({
  aiEnabled: true,
  aiPhotoEnabled: true,
  aiDailyLimit: 2,
  aiUsedToday: 0,
  teacherPriceUzs: 10000,
  card: null,
  staffPreview: false,
  aiTrialUsed: false,
  ...over,
});
const SHEETS = { typed: false, photos: 2 };
const TYPED = { typed: true, photos: 0 };
const choose = (c: EssayConfig, s: typeof SHEETS, picked: "AI" | "TEACHER" | null = null) => chooseEssayMode(essayModeOptions(c, s), picked, s.typed);

describe("kim tekshirsin: standart tanlov", () => {
  it("varaqqa yozilgan esse: ustoz, AI tanlansa AI qoladi", () => {
    expect(choose(cfg(), SHEETS)).toBe("TEACHER");
    expect(choose(cfg(), SHEETS, "AI")).toBe("AI");
  });

  it("ustoz narxi yoqilmagan: ustoz yopiq, AI tanlanadi", () => {
    const c = cfg({ teacherPriceUzs: null });
    expect(essayModeOptions(c, SHEETS)).toMatchObject({ teacherOff: "Tez orada", teacherNeedsPhoto: false });
    expect(choose(c, SHEETS)).toBe("AI");
    expect(choose(c, SHEETS, "TEACHER")).toBe("AI");
    expect(essayModeOptions(c, TYPED)).toMatchObject({ teacherOff: "Tez orada", teacherNeedsPhoto: false });
  });

  it("xodim koʻrigi: narx boʻlmasa ham ustoz ochiq", () => {
    expect(choose(cfg({ teacherPriceUzs: null, staffPreview: true }), SHEETS)).toBe("TEACHER");
  });

  it("telefonda yozilgan: standart AI, ustozga avval varaq rasmi kerak", () => {
    expect(essayModeOptions(cfg(), TYPED)).toMatchObject({ teacherOff: null, teacherNeedsPhoto: true });
    expect(choose(cfg(), TYPED)).toBe("AI");
    expect(choose(cfg(), TYPED, "TEACHER")).toBe("AI");
  });

  it("telefonda yozilgan, keyin rasm olingan: tanlangan ustoz qoladi, AIga qaytsa ham boʻladi", () => {
    const both = { typed: true, photos: 1 };
    expect(choose(cfg(), both, "TEACHER")).toBe("TEACHER");
    expect(choose(cfg(), both, "AI")).toBe("AI");
    expect(choose(cfg(), both)).toBe("AI");
  });

  it("AI yopiq: limit tugagan, sinov ishlatilgan yoki rasm oʻqimaydi", () => {
    expect(essayModeOptions(cfg({ aiUsedToday: 3 }), SHEETS)).toMatchObject({ left: 0, aiOff: "Bugungi limit tugadi" });
    expect(essayModeOptions(cfg({ aiTrialUsed: true }), SHEETS).aiOff).toContain("Bepul tekshiruv ishlatilgan");
    expect(essayModeOptions(cfg({ aiPhotoEnabled: false }), SHEETS).aiOff).not.toBeNull();
    expect(essayModeOptions(cfg({ aiPhotoEnabled: false }), TYPED).aiOff).toBeNull();
    // Telefonda yozilgan va AI yopiq: rasm olinmaguncha hech biri tanlanmaydi
    expect(choose(cfg({ aiUsedToday: 2 }), TYPED)).toBeNull();
  });

  it("sozlama hali kelmagan: hech biri tanlanmaydi", () => {
    expect(chooseEssayMode(essayModeOptions(undefined, SHEETS), "TEACHER", false)).toBeNull();
  });
});
