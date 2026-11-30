import { describe, expect, it } from "vitest";
import { matchesSearch, searchNorm } from "./text-search";

describe("matchesSearch", () => {
  it("so'z tartibi, katta-kichik harf, apostrof va @ farq qilmaydi", () => {
    expect(matchesSearch("ali val", "Valiyev Ali")).toBe(true);
    expect(matchesSearch("O‘G‘ILOY", "Og'iloy", "o'g'iloy")).toBe(true);
    expect(matchesSearch("@aziza", null, "aziza")).toBe(true);
    expect(matchesSearch("bobur", "Aziza")).toBe(false);
    expect(matchesSearch("  ", "x")).toBe(true);
    expect(searchNorm("  A  b ")).toBe("a b");
  });
});
