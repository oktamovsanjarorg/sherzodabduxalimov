import { describe, expect, it } from "vitest";
import { splitMonths } from "./period";

describe("bir necha oylik to'lovni oylarga bo'lish", () => {
  it("har oyga o'z davri; pul yig'indisi o'zgarmaydi", () => {
    expect(splitMonths("2026-11-25", "2027-01-24", 1_000_000)).toEqual([
      { start: "2026-11-25", end: "2026-12-24", amountUzs: 500_000 },
      { start: "2026-12-25", end: "2027-01-24", amountUzs: 500_000 },
    ]);
    const three = splitMonths("2026-12-01", "2027-02-28", 1_000_000);
    expect(three.map((x) => x.amountUzs)).toEqual([333_334, 333_333, 333_333]);
  });

  it("31-kundan boshlansa ham oylar uzluksiz va har biri boshqa oyda", () => {
    const x = splitMonths("2027-01-31", "2027-04-29", 900_000);
    expect(x.map((p) => `${p.start}..${p.end}`)).toEqual(["2027-01-31..2027-02-27", "2027-02-28..2027-03-30", "2027-03-31..2027-04-29"]);
  });

  it("bir oylik va to'liq oyga teng bo'lmagan davr bo'linmaydi", () => {
    expect(splitMonths("2026-12-01", "2026-12-31", 500_000)).toHaveLength(1);
    expect(splitMonths("2026-11-17", "2026-12-25", 800_000)).toEqual([{ start: "2026-11-17", end: "2026-12-25", amountUzs: 800_000 }]);
  });
});
