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

  it("interfeys yozuvi (oʻ, gʻ, ʼ) va eski yozuv (o', g', ') bir xil topiladi: ma'lumot o'zgartirilmagan", () => {
    // Bazadagi ism eski yozuvda, ustoz yangi yozuvda qidiradi (va aksincha)
    expect(matchesSearch("Gʻulom Qoʻchqorov", "G'ulom Qo'chqorov")).toBe(true);
    expect(matchesSearch("g'ulom qo'chqorov", "Gʻulom Qoʻchqorov")).toBe(true);
    expect(matchesSearch("maʼmura", "Ma'mura To`rayeva")).toBe(true);
    expect(matchesSearch("to'rayeva", "Maʼmura Toʻrayeva")).toBe(true);
    expect(matchesSearch("Oʻqish savodxonligi", "O'qish savodxonligi")).toBe(true);
    expect(searchNorm("Oʻgʻiloy")).toBe(searchNorm("O'g'iloy"));
    expect(searchNorm("Oʻgʻiloy")).toBe(searchNorm("O‘g‘iloy"));
    expect(searchNorm("Sanʼat")).toBe(searchNorm("San'at"));
    expect(searchNorm("Sanʼat")).toBe(searchNorm("San’at"));
    // Apostrof belgisi boshqa harfga tenglashmaydi
    expect(matchesSearch("gulom", "G'ulom")).toBe(false);
  });
});
