import { describe, expect, it } from "vitest";
import { followUpLine } from "./follow-up";

const today = "2026-12-26";
const line = (kind: Parameters<typeof followUpLine>[0]["kind"], note: string | null, promisedAt: string | null = null) =>
  followUpLine({ kind, note, promisedAt, createdAt: "2026-12-19T20:00:00.000Z" }, today);

describe("«Toʻlamadi» oynasidagi oldingi yozuvlar", () => {
  it("kun Toshkent vaqtida, matn ustoz yozganidek", () => {
    expect(line("REASON", "maosh olgach toʻlaymiz dedi")).toEqual({ day: "20-dekabr", text: "maosh olgach toʻlaymiz dedi" });
    expect(line("CALL", "koʻtarmadi").text).toBe("qoʻngʻiroq qildim, koʻtarmadi");
    expect(line("CALL", null).text).toBe("qoʻngʻiroq qildim");
    expect(line("PROMISE", null, "2026-12-28").text).toBe("28-dekabrda toʻlayman dedi");
    expect(line("BOT", null).text).toBe("bot eslatma yubordi");
  });
});
