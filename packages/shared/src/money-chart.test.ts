import { describe, expect, it } from "vitest";
import { dayTicks, labelledDays, mln, payDays, splitIncome } from "./money-chart";
import { rangeIncome, receivedDays, type AppMoney, type GroupMoney } from "./month-income";

const DEC = { from: "2026-12-01", to: "2026-12-26" };
const got = (receivedOn: string, amountUzs: number, month = "2026-12"): GroupMoney => ({ month, receivedOn, amountUzs, studying: true });

describe("mln soʻmda yozish", () => {
  it("vergul, ortiqcha nolsiz, kichik son yoʻqolmaydi", () => {
    expect([2_300_000, 6_000_000, 0, 50_000, 88_300_001].map((n) => mln(n))).toEqual(["2,3", "6", "0", "0,05", "88,3"]);
    expect(mln(1_450_000, 2)).toBe("1,45");
  });
  it("ustun: boʻlaklar yozuvi jamiga teng; xarajat koʻp boʻlsa ustundan oshmaydi, soni manfiy", () => {
    expect(splitIncome(6_000_000, 1_700_000)).toEqual({ net: 4_300_000, spent: 1_700_000, labels: { total: "6", net: "4,3", spent: "1,7" } });
    expect(splitIncome(3_800_000, 1_750_000).labels).toEqual({ total: "3,8", net: "2", spent: "1,8" });
    expect(splitIncome(1_000_000, 1_500_000)).toMatchObject({ net: 0, spent: 1_000_000, labels: { net: "-0,5" } });
    expect(splitIncome(500_000, 0)).toMatchObject({ net: 500_000, spent: 0 });
  });
});

describe("«Toʻlov kunlari»", () => {
  const groups = [got("2026-12-08", 2_000_000), got("2026-12-08", 300_000), got("2026-11-28", 500_000), got("2026-12-10", 400_000, "2026-11")];
  const app: AppMoney[] = [
    { day: "2026-12-10", kind: "ONLINE", amountUzs: 200_000 },
    { day: "2026-12-10", kind: "GROUP", amountUzs: 999 },
  ];
  it("faqat shu davr puli, olingan kunida; kunlar + davrdan tashqarida olingani = jami", () => {
    const d = receivedDays(DEC, groups, app);
    expect(d).toEqual({
      list: [
        { day: "2026-12-08", amountUzs: 2_300_000 },
        { day: "2026-12-10", amountUzs: 200_000 },
      ],
      outsideUzs: 500_000,
    });
    expect(d.list.reduce((t, x) => t + x.amountUzs, d.outsideUzs)).toBe(rangeIncome(DEC, groups, app).totalUzs);
    expect(payDays(d.list, DEC)).toMatchObject({ first: 1, last: 26, several: false, best: "Eng koʻpi 8-dekabrda: 2\u00a0300\u00a0000\u00a0soʻm" });
  });
  it("bir necha oy: oyning kuni boʻyicha yigʻiladi; pul yoʻq davr", () => {
    const list = [
      { day: "2026-11-08", amountUzs: 1_000_000 },
      { day: "2026-12-08", amountUzs: 500_000 },
    ];
    const p = payDays(list, { from: "2026-11-01", to: "2026-12-26" });
    expect(p).toMatchObject({ first: 1, last: 31, several: true, days: [{ n: 8, amountUzs: 1_500_000 }] });
    expect(p.best).toBe("Eng koʻpi oyning 8-kunlarida: 1\u00a0500\u00a0000\u00a0soʻm");
    expect(payDays([], DEC).best).toBeNull();
  });
  it("yozuvlar bir-biriga va balandroq ustunga tegmaydi, chetdagi kunlar koʻrinadi", () => {
    const days = [
      { n: 8, amountUzs: 2_300_000 },
      { n: 9, amountUzs: 400_000 },
      { n: 11, amountUzs: 500_000 },
      { n: 13, amountUzs: 500_000 },
      { n: 19, amountUzs: 500_000 },
    ];
    const labelled = labelledDays(days, 3);
    expect([...labelled]).toEqual([8, 11, 19]);
    expect(dayTicks({ first: 1, last: 26, several: false, days, best: null }, labelled)).toEqual([1, 8, 11, 19, 26]);
    expect(dayTicks({ first: 1, last: 20, several: false, days, best: null }, labelled)).toEqual([1, 8, 11, 19]);
  });
});
