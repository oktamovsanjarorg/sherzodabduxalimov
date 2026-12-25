import { describe, expect, it } from "vitest";
import { byName, initials, newcomerLine, studentFlags, studentViewSections } from "./student-list";

const NOW = Date.parse("2026-12-25T18:00:00+05:00");
const ok = {
  blocked: false,
  payState: "PAID",
  state: "GROUP",
  subscriptionEndsAt: null,
  telegramLinked: true,
  parents: { approved: 1, pending: 0, contacts: 0 },
} as const;

describe("studentFlags", () => {
  it("hammasi joyida bo'lsa belgi yo'q; muhlatdagi to'lov ham belgi emas", () => {
    expect(studentFlags(ok, NOW)).toEqual([]);
    expect(studentFlags({ ...ok, payState: "DUE" }, NOW)).toEqual([]);
  });
  it("qarzdor birinchi turadi", () => {
    expect(studentFlags({ ...ok, payState: "DEBTOR", telegramLinked: false, parents: { approved: 0, pending: 0, contacts: 0 } }, NOW)).toEqual([
      "DEBTOR",
      "NO_BOT",
      "NO_PARENT",
    ]);
  });
  it("ota-ona so'rovi yoki raqami bo'lsa «Ota-ona yo'q» chiqmaydi", () => {
    expect(studentFlags({ ...ok, parents: { approved: 0, pending: 1, contacts: 0 } }, NOW)).toEqual([]);
    expect(studentFlags({ ...ok, parents: { approved: 0, pending: 0, contacts: 1 } }, NOW)).toEqual([]);
  });
  it("obunasi tugagan: faqat online va sanasi o'tgan bo'lsa", () => {
    const online = { ...ok, state: "ONLINE", payState: null } as const;
    expect(studentFlags({ ...online, subscriptionEndsAt: "2026-12-20T00:00:00Z" }, NOW)).toEqual(["SUB_ENDED"]);
    expect(studentFlags({ ...online, subscriptionEndsAt: "2027-01-20T00:00:00Z" }, NOW)).toEqual([]);
    expect(studentFlags({ ...ok, subscriptionEndsAt: "2026-12-20T00:00:00Z" }, NOW)).toEqual([]);
  });
  it("ko'rib chiqilmagan o'quvchida faqat blok belgisi", () => {
    const none = { approved: 0, pending: 0, contacts: 0 };
    expect(studentFlags({ ...ok, state: "NEW", parents: none }, NOW)).toEqual([]);
    expect(studentFlags({ ...ok, state: "NEW", parents: none, blocked: true }, NOW)).toEqual(["BLOCKED"]);
  });
});

describe("ro'yxat", () => {
  it("bosh harflar", () => {
    expect(initials("Akmal Joʻrayev")).toBe("AJ");
    expect(initials("  nargiza ")).toBe("N");
    expect(initials("")).toBe("?");
  });
  it("alifbo tartibi katta-kichik harfga qaramaydi", () => {
    expect([{ name: "Bekzod" }, { name: "anvar" }, { name: "Akmal" }].sort(byName).map((x) => x.name)).toEqual(["Akmal", "anvar", "Bekzod"]);
  });
  it("tanlov ro'yxati: guruhlar, holatlar, qolganlar", () => {
    const s = studentViewSections({
      all: 5,
      groups: [
        { id: "g1", name: "Du 9:00", isActive: true, count: 3 },
        { id: "g2", name: "Eski", isActive: false, count: 1 },
      ],
      online: 0,
      none: 1,
      parents: 2,
      bot: 7,
    });
    expect(s.map((x) => x.map((i) => i.id))).toEqual([
      ["all", "g1", "g2"],
      ["online", "none"],
      ["parents", "bot"],
    ]);
    expect(s[0]?.[2]?.hint).toBe("Yopilgan guruh");
  });
});

describe("newcomerLine", () => {
  const none = { lessons: 0, tests: 0, essays: 0 };
  const at = "2026-12-25T10:44:00+05:00";
  it("bugun kirgan, hech narsa qilmagan", () => {
    expect(newcomerLine({ createdAt: at, lastSeenAt: at, activity: none }, NOW)).toBe("Bugun 10:44 da kirdi, hali esse va test yoʻq");
  });
  it("ishlari va oxirgi marta ochgani", () => {
    const line = newcomerLine({ createdAt: "2026-11-02T09:00:00+05:00", lastSeenAt: at, activity: { lessons: 0, tests: 2, essays: 1 } }, NOW);
    expect(line).toBe("2-noyabr, 09:00 da kirdi, oxirgi marta bugun 10:44 da ochdi, 1 esse, 2 test");
  });
  it("oldingi yil: soatsiz", () => {
    const old = "2025-11-02T09:00:00+05:00";
    expect(newcomerLine({ createdAt: old, lastSeenAt: old, activity: none }, NOW)).toBe("2-noyabr, 2025 kirdi, hali esse va test yoʻq");
  });
});
