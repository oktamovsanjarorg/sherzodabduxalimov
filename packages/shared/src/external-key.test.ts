import { describe, expect, it } from "vitest";
import { KEY_ANNUL, answerTotals, applyKeyEdits, normalizeKey } from "./external-key";
import { parseOmrExport } from "./external-omr";

describe("normalizeKey", () => {
  it("harflarni katta, takrorsiz, tartibda qaytaradi", () => {
    expect(normalizeKey(" b ")).toBe("B");
    expect(normalizeKey("c, a")).toBe("AC");
    expect(normalizeKey("ANNUL")).toBe(KEY_ANNUL);
  });
  it("harf bo'lmasa null", () => {
    expect(normalizeKey("")).toBeNull();
    expect(normalizeKey("True")).toBeNull();
    expect(normalizeKey("12")).toBeNull();
  });
});

describe("applyKeyEdits", () => {
  const scan = "cwbc";
  const choices = ["A", "B", "", "C"];
  it("o'zgarmagan savollar skaner bahosida qoladi", () => {
    expect(applyKeyEdits(scan, choices, {})).toBe(scan);
  });
  it("yangi kalit: belgilangan harf mos kelsa to'g'ri, aks holda xato, belgisiz bo'sh", () => {
    expect(applyKeyEdits(scan, choices, { "1": "B", "2": "B", "3": "A" })).toBe("wcbc");
  });
  it("bir nechta to'g'ri javob qabul qilinadi", () => {
    expect(applyKeyEdits(scan, choices, { "1": "AB", "2": "AB" })).toBe("ccbc");
  });
  it("bekor qilingan savol hammaga to'g'ri", () => {
    expect(applyKeyEdits(scan, choices, { "2": KEY_ANNUL, "3": KEY_ANNUL })).toBe("cccc");
  });
});

describe("answerTotals", () => {
  it("to'g'ri, xato, bo'sh va bo'limlar", () => {
    const t = answerTotals("cwbc", [{ title: "A", fromQ: 1, toQ: 2 }]);
    expect(t).toMatchObject({ correct: 2, wrong: 1, blank: 1, score: 2, percent: 50 });
    expect(t.sections[0]).toMatchObject({ correct: 1, max: 2 });
  });
});

describe("skaner eksporti: harflar va kalit", () => {
  it("o'quvchi harflari va eng ko'p uchragan kalit olinadi; harfsiz savolda bo'sh", () => {
    const head = ["Имя", "Sertifikat -1-2"];
    for (let q = 1; q <= 2; q++) head.push(`Q ${q} Options`, `Q ${q} Key`, `Q ${q} Marks`);
    const rows = [
      ["Aziz", "1", "a", "A", "1", "True", "True", "0"],
      ["Lola", "0", "", "A", "0", "", "True", "0"],
    ];
    const p = parseOmrExport([head, ...rows].map((r) => r.join(",")).join("\n"), null);
    expect(p.answerKey).toEqual(["A", ""]);
    expect(p.rows[0].choices).toEqual(["A", ""]);
    expect(p.rows[1].choices).toEqual(["", ""]);
  });
});
