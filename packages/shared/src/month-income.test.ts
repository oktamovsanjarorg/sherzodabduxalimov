import { describe, expect, it } from "vitest";
import { incomePartsLine, leftLine, monthIncome, otherMonthsLine, paymentDoubts, type AppMoney, type GroupMoney } from "./month-income";

const plain = (s: string | null) => s?.replace(/\u00a0/g, " ");
const pay = (month: string, receivedOn: string, amountUzs: number): GroupMoney => ({ month, receivedOn, amountUzs, studying: true });
/** n ta yozuv, jami summasi aynan `sum` */
const many = (n: number, month: string, receivedOn: string, sum: number) => {
  const each = Math.floor(sum / n);
  return Array.from({ length: n }, (_, i) => pay(month, receivedOn, i ? each : sum - each * (n - 1)));
};

describe("oy tushumi", () => {
  // Prod, 2026-12-25: avval «Dekabrda tushdi 127 250 001» chiqardi, 53 650 000 soʻmi noyabrniki edi
  const prod = [
    ...many(70, "2026-11", "2026-11-20", 34_650_001),
    ...many(101, "2026-11", "2026-12-10", 53_650_000),
    ...many(145, "2026-12", "2026-12-12", 71_100_001),
    pay("2026-12", "2026-11-28", 500_000),
    ...many(4, "2027-01", "2026-12-24", 2_000_000),
    pay("2027-11", "2026-12-24", 500_000),
  ];

  it("proddagi dekabr: 71 600 001; noyabr va keyingi oylar puli tagida alohida", () => {
    const dec = monthIncome("2026-12", prod, []);
    expect(dec.totalUzs).toBe(71_600_001);
    expect(plain(otherMonthsLine(dec))).toBe("Dekabrda yana olingan: noyabr uchun 53 650 000, keyingi oylar uchun 2 500 000");
    const nov = monthIncome("2026-11", prod, []);
    expect(nov.totalUzs).toBe(88_300_001);
    expect(plain(otherMonthsLine(nov))).toBe("Noyabrda yana olingan: dekabr uchun 500 000");
  });

  it("har soʻm faqat bitta oyda: oylar jami barcha toʻlovlar jamiga teng", () => {
    const sum = ["2026-11", "2026-12", "2027-01", "2027-11"].reduce((t, m) => t + monthIncome(m, prod, []).totalUzs, 0);
    expect(sum).toBe(prod.reduce((t, x) => t + x.amountUzs, 0));
  });

  it("online va esse qoʻshiladi, guruh cheki qoʻshilmaydi (uning oylik yozuvi bor)", () => {
    const app: AppMoney[] = [
      { day: "2026-12-15", kind: "ONLINE", amountUzs: 150_000 },
      { day: "2026-12-15", kind: "ESSAY", amountUzs: 10_000 },
      { day: "2026-12-15", kind: "GROUP", amountUzs: 500_000 },
      { day: "2026-11-15", kind: "ESSAY", amountUzs: 10_000 },
    ];
    const i = monthIncome("2026-12", [pay("2026-12", "2026-12-05", 500_000)], app);
    expect(i).toMatchObject({ groupsUzs: 500_000, onlineUzs: 150_000, essaysUzs: 10_000, essaysCount: 1, totalUzs: 660_000, otherMonths: [] });
    expect(plain(incomePartsLine(i))).toBe("Guruhlar 500 000, online obuna 150 000, esse 10 000");
  });

  it("guruhda yoʻq oʻquvchining puli oʻz oyida qoladi va alohida koʻrinadi", () => {
    const list = [pay("2026-11", "2026-11-05", 500_000), ...many(3, "2026-11", "2026-12-05", 1_500_000).map((x) => ({ ...x, studying: false }))];
    const i = monthIncome("2026-11", list, []);
    expect(i).toMatchObject({ groupsUzs: 2_000_000, totalUzs: 2_000_000, left: { students: 3, amountUzs: 1_500_000 } });
    expect(plain(leftLine(i))).toBe("Shundan hozir guruhda yoʻq 3 oʻquvchidan 1 500 000");
    expect(leftLine(monthIncome("2026-12", list, []))).toBeNull();
  });

  it("izoh faqat kerak boʻlsa; uzoq oy yili bilan", () => {
    const own = monthIncome("2026-12", [pay("2026-12", "2026-12-05", 500_000)], []);
    expect(otherMonthsLine(own)).toBeNull();
    expect(incomePartsLine(own)).toBeNull();
    const far = [pay("2027-11", "2026-12-05", 500_000), pay("2026-10", "2026-12-05", 1000), pay("2026-11", "2026-12-05", 2000)];
    expect(plain(otherMonthsLine(monthIncome("2026-12", far, [])))).toBe("Dekabrda yana olingan: oldingi oylar uchun 3 000, 2027-yil noyabr uchun 500 000");
  });
});

describe("«Toʻgʻrimi?» savoli", () => {
  const d = (p: Partial<Parameters<typeof paymentDoubts>[0]>) =>
    paymentDoubts({ amountUzs: 500_000, start: "2026-12-10", end: "2027-01-09", today: "2026-12-25", ...p });

  it("oddiy toʻlov, oʻtgan oy, 3 va 6 oylik davrda soʻralmaydi", () => {
    expect(d({})).toEqual([]);
    expect(d({ start: "2026-11-10", end: "2026-12-09" })).toEqual([]);
    expect(d({ end: "2027-03-09" })).toEqual([]);
    expect(d({ end: "2027-06-09" })).toEqual([]);
    expect(d({ amountUzs: 1000 })).toEqual([]);
    expect(d({ amountUzs: 0 })).toEqual([]);
  });

  it("1 000 soʻmdan kam summa va 6 oydan uzoq yoki uzun davr", () => {
    expect(d({ amountUzs: 1 })).toEqual(["Summa juda kichik: 1 soʻm"]);
    expect(d({ start: "2027-11-05", end: "2027-12-04" })).toEqual(["Davr uzoq kelajakda: 2027-yil 5-noyabrdan"]);
    expect(d({ start: "2026-04-10", end: "2026-05-09" })).toEqual(["Davr ancha oldin tugagan: 2026-yil 9-mayda"]);
    expect(d({ end: "2027-12-09" })).toEqual(["Davr juda uzun: 365 kun"]);
  });
});
