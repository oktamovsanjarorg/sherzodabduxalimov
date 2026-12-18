import { describe, expect, it } from "vitest";
import { fmtScore } from "./Bands";

describe("fmtScore()", () => {
  it("kasr vergul bilan, bitta xonagacha", () => {
    expect(fmtScore(21)).toBe("21");
    expect(fmtScore(17.5)).toBe("17,5");
    expect(fmtScore(1.25)).toBe("1,3");
    expect(fmtScore(0)).toBe("0");
  });
});
