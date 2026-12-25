import { describe, expect, it } from "vitest";
import { lessonTitle } from "./admin-today-types";

describe("lessonTitle: dars soati bir marta yoziladi", () => {
  it("guruh nomida soat boʻlsa, qoʻshilmaydi", () => {
    expect(lessonTitle({ name: "Du-Chor-Ju 9:00", startMin: 540 })).toBe("Du-Chor-Ju 9:00");
    expect(lessonTitle({ name: "Se-Pay 09.00 guruhi", startMin: 540 })).toBe("Se-Pay 09.00 guruhi");
  });
  it("nomda soat boʻlmasa, jadvaldagi vaqt qoʻshiladi", () => {
    expect(lessonTitle({ name: "Du-Chor-Ju", startMin: 545 })).toBe("Du-Chor-Ju 9:05");
    expect(lessonTitle({ name: "11-sinf 2026", startMin: 840 })).toBe("11-sinf 2026 14:00");
  });
  it("vaqti yoʻq dars: faqat nomi", () => {
    expect(lessonTitle({ name: "Kechki guruh", startMin: null })).toBe("Kechki guruh");
  });
});
