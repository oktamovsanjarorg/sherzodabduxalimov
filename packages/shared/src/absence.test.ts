import { describe, expect, it } from "vitest";
import { absenceDayWord, absenceLine, absenceNoticeInput, absenceSaid, absenceSource, lessonDaysAhead } from "./absence";

describe("«Nega kelmadi?» yozuvlari", () => {
  it("kim aytgani: bog'lanishdagi yoki ustoz yozgan so'zdan", () => {
    expect(["ona", "Onasi", "ota", "Otasi", "Ota-ona", null].map((r) => absenceSource(r))).toEqual([
      "MOTHER",
      "MOTHER",
      "FATHER",
      "FATHER",
      "PARENT",
      "PARENT",
    ]);
  });

  it("ustozda ism tagida", () => {
    const sick = { kind: "SICK" as const, text: null, by: "MOTHER" as const };
    expect(absenceLine({ status: "ABSENT", reason: sick })).toBe("Kasal, onasi aytdi");
    expect(absenceLine({ status: "ABSENT", reason: null })).toBe("Sababi aytilmagan");
    expect(absenceLine({ status: "ABSENT", note: "Kechikdi" })).toBe("Kechikdi");
    expect(absenceLine({ status: null, reason: sick })).toBe("Sababli, oldindan aytilgan: kasal");
    expect(absenceLine({ status: "EXCUSED", reason: sick })).toBe("Sababli, oldindan aytilgan: kasal");
    expect(absenceLine({ status: "EXCUSED" })).toBe("Sababli");
    expect(absenceSaid({ kind: "OTHER", text: "toʻyga ketdik", by: "STUDENT" })).toBe("Toʻyga ketdik, oʻzi aytdi");
  });

  it("«Boshqa»da sabab yozilishi shart", () => {
    const base = { date: "2026-12-28", kind: "OTHER" };
    expect(absenceNoticeInput.safeParse(base).success).toBe(false);
    expect(absenceNoticeInput.safeParse({ ...base, text: "  " }).success).toBe(false);
    expect(absenceNoticeInput.safeParse({ ...base, text: "Toʻy" }).success).toBe(true);
    expect(absenceNoticeInput.safeParse({ ...base, kind: "SICK" }).success).toBe(true);
  });

  it("oldindan aytsa bo'ladigan kunlar: dars boshlangach bugun chiqmaydi", () => {
    // 2026-12-25 juma
    const at = (min: number) => lessonDaysAhead("Du/Chor/Ju 14:00", "2026-12-25", min);
    expect(at(13 * 60)).toEqual(["2026-12-25", "2026-12-28", "2026-12-30", "2027-01-01", "2027-01-04", "2027-01-06"]);
    expect(at(14 * 60)[0]).toBe("2026-12-28");
    expect(lessonDaysAhead(null, "2026-12-25", 600)).toHaveLength(6);
  });

  it("xabardagi kun", () => {
    expect(absenceDayWord("2026-12-26", "2026-12-26")).toBe("bugun");
    expect(absenceDayWord("2026-12-31", "2027-01-01")).toBe("kecha");
    expect(absenceDayWord("2026-12-24", "2026-12-26")).toBe("24.12.2026 kuni");
  });
});
