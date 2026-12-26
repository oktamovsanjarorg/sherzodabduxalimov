import { describe, expect, it } from "vitest";
import { isWholeMonths, moneyDay, monthPart, rangeKind, rangeMonths, rangePresets, rangeTitle, thisMonthRange, threeMonths } from "./date-range";
import { type GroupMoney, monthIncome, rangeIncome } from "./month-income";

const TODAY = "2026-12-26";
const preset = (label: string, today = TODAY) => rangePresets(today).find((p) => p.label === label)?.range;

describe("Davr", () => {
  it("tayyor tugmalar", () => {
    expect(preset("Bugun")).toEqual({ from: TODAY, to: TODAY });
    expect(preset("Shu hafta")).toEqual({ from: "2026-12-21", to: TODAY });
    expect(preset("Shu hafta", "2026-12-27")).toEqual({ from: "2026-12-21", to: "2026-12-27" });
    expect(preset("Oʻtgan oy", "2027-01-31")).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(preset("Oxirgi 3 oy")).toEqual({ from: "2026-10-01", to: TODAY });
    expect(preset("Oʻquv yili boshidan")?.from).toBe("2026-09-01");
    expect(preset("Oʻquv yili boshidan", "2027-03-05")?.from).toBe("2026-09-01");
    expect(preset("Oʻquv yili boshidan", "2027-09-01")?.from).toBe("2027-09-01");
  });

  it("qaysi tugma tanlangan", () => {
    expect(rangeKind(thisMonthRange(TODAY), TODAY)).toBe("MONTH");
    expect(rangeKind(threeMonths(TODAY), TODAY)).toBe("THREE");
    expect(rangeKind({ from: "2026-11-01", to: TODAY }, TODAY)).toBe("CUSTOM");
  });

  it("sarlavha", () => {
    expect(rangeTitle({ from: "2026-12-01", to: TODAY }, TODAY)).toBe("1–26-dekabr");
    expect(rangeTitle({ from: "2026-11-01", to: TODAY }, TODAY)).toBe("1-noyabr – 26-dekabr");
    expect(rangeTitle({ from: TODAY, to: TODAY }, TODAY)).toBe("26-dekabr");
    expect(rangeTitle({ from: "2026-12-01", to: "2027-01-05" }, "2027-01-05")).toBe("1-dekabr 2026 – 5-yanvar 2027");
  });

  it("oylar va oy boʻlagi yil chegarasida ham", () => {
    const r = { from: "2026-11-15", to: "2027-02-03" };
    expect(rangeMonths(r)).toEqual(["2026-11", "2026-12", "2027-01", "2027-02"]);
    expect(monthPart(r, "2026-11")).toEqual({ from: "2026-11-15", to: "2026-11-30" });
    expect(monthPart(r, "2027-02")).toEqual({ from: "2027-02-01", to: "2027-02-03" });
  });

  it("toʻliq oylar: 1-kundan oy oxirigacha yoki bugungacha", () => {
    expect(isWholeMonths({ from: "2026-10-01", to: "2026-11-30" }, TODAY)).toBe(true);
    expect(isWholeMonths({ from: "2026-10-01", to: TODAY }, TODAY)).toBe(true);
    expect(isWholeMonths({ from: "2026-10-01", to: "2026-11-29" }, TODAY)).toBe(false);
    expect(isWholeMonths({ from: "2026-10-02", to: "2026-11-30" }, TODAY)).toBe(false);
  });

  it("pul oʻz oyida turadi: oldin olingani 1-kuni, keyin olingani oxirgi kuni", () => {
    expect(moneyDay("2026-11", "2026-10-28")).toBe("2026-11-01");
    expect(moneyDay("2026-11", "2026-11-12")).toBe("2026-11-12");
    expect(moneyDay("2026-11", "2026-12-03")).toBe("2026-11-30");
  });

  it("davr boʻlaklari yigʻindisi doim butun davrga teng", () => {
    const g = (month: string, receivedOn: string, amountUzs: number): GroupMoney => ({ month, receivedOn, amountUzs, studying: true });
    const money = [g("2026-11", "2026-10-30", 1), g("2026-11", "2026-11-14", 20), g("2026-11", "2026-12-02", 300), g("2026-12", "2026-12-15", 4000)];
    const sum = (from: string, to: string) => rangeIncome({ from, to }, money, []).totalUzs;
    expect(sum("2026-11-01", "2026-12-31")).toBe(4321);
    expect(sum("2026-11-01", "2026-11-14") + sum("2026-11-15", "2026-12-15") + sum("2026-12-16", "2026-12-31")).toBe(4321);
    expect(monthIncome("2026-11", money, []).totalUzs + monthIncome("2026-12", money, []).totalUzs).toBe(4321);
  });
});
