import { describe, expect, it } from "vitest";
import { ANNOUNCE_EVERYONE, announceTargetLabel, restoreAnnounceTarget } from "./announce-target";

const NAMES: Record<string, string> = { g1: "Du-Chor-Ju 9:00", g2: "Se-Pay-Shan", g3: "Kechki" };
const label = (p: Partial<typeof ANNOUNCE_EVERYONE>) => announceTargetLabel({ ...ANNOUNCE_EVERYONE, ...p }, (id) => NAMES[id]);

describe("«Kimga» yozuvi", () => {
  it("rol, guruh va belgi", () => {
    expect(label({})).toBe("Hammaga");
    expect(label({ roles: ["PARENT"] })).toBe("Ota-onalar");
    expect(label({ groupIds: ["g1"] })).toBe("Du-Chor-Ju 9:00");
    expect(label({ groupIds: ["g1"], tags: ["DEBTOR"], roles: ["STUDENT"] })).toBe("Du-Chor-Ju 9:00, qarzdorlar · Oʻquvchilar");
    expect(label({ groupIds: ["g1", "g2", "g3"] })).toBe("3 ta guruh");
    expect(label({ modes: ["ONLINE", "NO_GROUP"] })).toBe("Online, guruhsiz");
  });
  it("xodimlar va qo'lda tanlanganlar", () => {
    expect(label({ roles: ["STUDENT", "PARENT", "ASSISTANT"] })).toBe("Hammaga + xodimlar");
    expect(label({ roles: ["ASSISTANT"] })).toBe("Xodimlar");
    expect(label({ roles: [], userIds: ["a", "b"] })).toBe("2 kishi");
    expect(label({ roles: [] })).toBe("Hech kim tanlanmagan");
  });
});

describe("oxirgi tanlov", () => {
  const read = (v: object | string, allowed = { groupIds: ["g1"], debtors: true }) =>
    restoreAnnounceTarget(typeof v === "string" ? v : JSON.stringify({ ...ANNOUNCE_EVERYONE, ...v }), allowed);
  it("saqlanganini qaytaradi, yo'q guruhni tashlaydi", () => {
    expect(read({ groupIds: ["g1", "yopilgan"], tags: ["DEBTOR"] })).toMatchObject({ groupIds: ["g1"], tags: ["DEBTOR"] });
  });
  it("tanlov kengayib ketmaydi: guruhi yoki belgisi butunlay yo'qolsa bekor", () => {
    expect(read({ groupIds: ["yopilgan"] })).toBeNull();
    expect(read({ tags: ["DEBTOR"] }, { groupIds: [], debtors: false })).toBeNull();
  });
  it("buzilgan yozuv", () => {
    expect(read("{")).toBeNull();
    expect(read('{"roles":["ADMIN"]}')).toBeNull();
    expect(read({ roles: [] })).toBeNull();
  });
});
