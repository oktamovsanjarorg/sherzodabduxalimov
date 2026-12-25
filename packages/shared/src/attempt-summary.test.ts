import { describe, expect, it } from "vitest";
import { attemptTone, attemptVerdict, correctLine, showsPoints } from "./attempt-summary";
import type { MilliyBreakdown } from "./content-types";

const q = (isCorrect: boolean, maxPoints = 1, type: "SINGLE" | "TEXT" | "ESSAY" = "SINGLE") => ({ type, isCorrect, maxPoints });

describe("attempt-summary", () => {
  it("doira rangi: 80 dan yuqori, 50 dan yuqori, past", () => {
    expect([attemptTone(80, 80), attemptTone(79, 79), attemptTone(50, 50), attemptTone(49, 49)]).toEqual(["high", "mid", "mid", "low"]);
    // Milliy sertifikat: doira 75 ballik shkaladan, quyi chegara test foizidan
    expect(attemptTone(40, 55)).toBe("mid");
  });
  it("xulosa soʻzi chegaralari", () => {
    expect([86, 85, 70, 69, 50, 49].map(attemptVerdict)).toEqual([
      "Aʼlo natija!",
      "Yaxshi natija",
      "Yaxshi natija",
      "Yomon emas",
      "Yomon emas",
      "Mavzuni takrorlang",
    ]);
  });
  it("toʻgʻri javoblar qatori: esse sanalmaydi", () => {
    expect(correctLine([q(true), q(false), q(false), q(false)])).toBe("4 tadan 1 tasi toʻgʻri");
    expect(correctLine([q(true), q(true, 24, "ESSAY")])).toBe("1 tadan 1 tasi toʻgʻri");
    expect(correctLine([q(true, 24, "ESSAY")])).toBeNull();
  });
  it("ball faqat savollar har xil ballik yoki esse boʻlsa", () => {
    const milliy = {} as MilliyBreakdown;
    expect(showsPoints({ milliy: null, questions: [q(true), q(false)] })).toBe(false);
    expect(showsPoints({ milliy: null, questions: [q(true, 2), q(false, 2)] })).toBe(false);
    expect(showsPoints({ milliy: null, questions: [q(true, 1), q(false, 2.5)] })).toBe(true);
    expect(showsPoints({ milliy: null, questions: [q(true, 24, "ESSAY")] })).toBe(true);
    expect(showsPoints({ milliy, questions: [q(true, 1), q(false, 2)] })).toBe(false);
    expect(showsPoints({ milliy: null, questions: [] })).toBe(false);
  });
});
