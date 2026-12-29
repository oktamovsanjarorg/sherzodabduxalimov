import { describe, expect, it } from "vitest";
import { expenseDayIn, expenseDays, expenseSums, netLines } from "./expense-plan";

const TODAY = "2026-12-26";
const YEAR = { from: "2026-01-01", to: "2027-12-31" };
const rent = { date: "2026-10-05", repeats: true, until: null };
const plain = (s: string) => s.replace(/\u00a0/g, " ");

describe("Xarajat", () => {
  it("har oylik xarajat har oyda bir marta, kuni kelmagani chiqmaydi", () => {
    expect(expenseDays(rent, YEAR, TODAY)).toEqual(["2026-10-05", "2026-11-05", "2026-12-05"]);
    expect(expenseDays({ ...rent, date: "2026-10-28" }, YEAR, TODAY)).toEqual(["2026-10-28", "2026-11-28"]);
    expect(expenseDays(rent, { from: "2026-11-06", to: "2026-12-04" }, TODAY)).toEqual([]);
  });

  it("31-kun qisqa oyda oxirgi kun, keyin yana 31", () => {
    expect(expenseDays({ ...rent, date: "2026-10-31" }, YEAR, "2027-03-31")).toEqual([
      "2026-10-31",
      "2026-11-30",
      "2026-12-31",
      "2027-01-31",
      "2027-02-28",
      "2027-03-31",
    ]);
  });

  it("toʻxtatilgani shu kungacha, bir martalik faqat oʻz kuni", () => {
    expect(expenseDays({ ...rent, until: "2026-11-30" }, YEAR, TODAY)).toEqual(["2026-10-05", "2026-11-05"]);
    const once = { date: "2026-12-10", repeats: false, until: null };
    expect(expenseDays(once, { from: "2026-12-10", to: "2026-12-10" }, TODAY)).toEqual(["2026-12-10"]);
    expect(expenseDays(once, { from: "2026-12-11", to: TODAY }, TODAY)).toEqual([]);
  });

  it("bir martalik xarajat kuni kelmaguncha ayirilmaydi", () => {
    const later = { date: "2026-12-31", repeats: false, until: null };
    expect(expenseDays(later, YEAR, TODAY)).toEqual([]);
    expect(expenseDays(later, YEAR, "2026-12-31")).toEqual(["2026-12-31"]);
  });

  it("oʻzgarish shu oydagi kunidan", () => {
    expect(expenseDayIn(rent, "2026-12")).toBe("2026-12-05");
    expect(expenseDayIn({ date: "2026-10-31" }, "2027-02")).toBe("2027-02-28");
    expect(expenseDayIn({ date: "2027-01-05" }, "2026-12")).toBe("2027-01-05");
  });

  it("ayirmalar va qoʻlda qolgani; xarajat boʻlmasa yoʻq", () => {
    const sums = expenseSums([
      { category: "RENT", amountUzs: 400_000 },
      { category: "SALARY", amountUzs: 800_000 },
      { category: "SERVER", amountUzs: 60_000 },
      { category: "ADS", amountUzs: 40_000 },
      { category: "PARTNER", amountUzs: 500_000 },
    ]);
    expect(netLines(3_800_000, sums)?.map((l) => plain(`${l.label} ${l.value}`))).toEqual([
      "Jami toʻlandi 3 800 000 soʻm",
      "Yordamchilar − 800 000 soʻm",
      "Sherik ustoz ulushi − 500 000 soʻm",
      "Ijara − 400 000 soʻm",
      "Boshqa − 100 000 soʻm",
      "Qoʻlingizda qoldi 2 000 000 soʻm",
    ]);
    expect(netLines(3_800_000, [])).toBeNull();
    expect(netLines(3_800_000, null)).toBeNull();
  });
});
