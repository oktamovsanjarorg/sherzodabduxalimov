import { describe, expect, it } from "vitest";
import { formatMoney } from "./format";
import { ledgerBucket } from "./offline-status";
import { alsoRest, isDiscountNote, monthsIn, paidRows, periodPrice, type RestRecord, restOf, restText, restTotal } from "./pay-rest";
import { payStatusText } from "./pay-status";
import { paymentText } from "./today-types";

const DEC = { start: "2026-12-08", end: "2027-01-07" };
const record = (over: Partial<RestRecord> = {}): RestRecord => ({ ...DEC, amountUzs: 300_000, priceUzs: 500_000, rest: "WAIT", note: "Naqd", ...over });
const old = (over: Partial<RestRecord> = {}) => record({ priceUzs: null, rest: null, ...over });

describe("restOf: oydan qancha qolgan", () => {
  it("yangi qisman yozuv: yozilgan paytdagi narxdan hisoblanadi, narx keyin oshsa ham o'zgarmaydi", () => {
    expect(restOf(record(), 500_000)).toEqual({ priceUzs: 500_000, restUzs: 200_000, confirmed: true });
    expect(restOf(record(), 600_000)?.restUzs).toBe(200_000);
  });
  it("chegirma, bepul va to'liq to'langan: qoldiq yo'q", () => {
    expect(restOf(record({ rest: "DISCOUNT" }), 500_000)).toBeNull();
    expect(restOf(record(), 0)).toBeNull();
    expect(restOf(record({ amountUzs: 500_000, rest: null }), 600_000)).toBeNull();
  });
  it("eski yozuv: ustoz aytmaguncha tasdiqlanmagan; izohi «Chegirma» yoki summasi yo'q bo'lsa qoldiq emas", () => {
    expect(restOf(old(), 500_000)).toEqual({ priceUzs: 500_000, restUzs: 200_000, confirmed: false });
    expect(restOf(old({ note: "Chegirma, akasi" }), 500_000)).toBeNull();
    expect(restOf(old({ amountUzs: 0 }), 500_000)).toBeNull();
    // Oldindan chegirmasi bor o'quvchi: o'z narxini to'lagan
    expect(restOf(old(), 300_000)).toBeNull();
  });
  it("yarim oylik davr: narxi noma'lum, qarz to'qilmaydi", () => {
    expect(restOf(old({ end: "2026-12-22" }), 500_000)).toBeNull();
  });
});

describe("davr narxi", () => {
  it("oy boshi-oxiri bir-ikki kun farq qilsa ham bir oy; ikki oy ikki narx", () => {
    expect(monthsIn("2026-12-05", "2027-01-05")).toBe(1);
    expect(periodPrice("2026-12-01", "2027-01-31", 500_000)).toBe(1_000_000);
    expect(monthsIn("2026-12-01", "2026-12-14")).toBeNull();
    expect(periodPrice(DEC.start, DEC.end, null)).toBeNull();
  });
});

describe("paidRows: «Toʻladi» qanday yoziladi", () => {
  const rows = (amountUzs: number, end = DEC.end, discount = false) =>
    paidRows({ start: DEC.start, end, amountUzs, feeUzs: 500_000, discount }).map((r) => [r.start, r.amountUzs, r.rest]);
  it("bir oy: to'liq, qisman va chegirma", () => {
    expect(rows(500_000)).toEqual([["2026-12-08", 500_000, null]]);
    expect(rows(300_000)).toEqual([["2026-12-08", 300_000, "WAIT"]]);
    expect(rows(300_000, DEC.end, true)).toEqual([["2026-12-08", 300_000, "DISCOUNT"]]);
  });
  it("ikki oyga yetmagan pul avval birinchi oyni to'ldiradi, puli yo'q oy yozilmaydi", () => {
    const two = "2027-02-07";
    expect(rows(700_000, two)).toEqual([
      ["2026-12-08", 500_000, null],
      ["2027-01-08", 200_000, "WAIT"],
    ]);
    expect(rows(400_000, two)).toEqual([["2026-12-08", 400_000, "WAIT"]]);
  });
  it("chegirmali ikki oy: teng bo'linadi, yig'indisi aynan o'sha pul", () => {
    const r = rows(700_000, "2027-02-07", true);
    expect(r.map((x) => x[2])).toEqual(["DISCOUNT", "DISCOUNT"]);
    expect(r.reduce((t, x) => t + Number(x[1]), 0)).toBe(700_000);
  });
  it("narx noma'lum: qarz yozilmaydi", () => {
    expect(paidRows({ ...DEC, amountUzs: 300_000, feeUzs: null, discount: false })[0]).toMatchObject({ priceUzs: null, rest: null });
  });
});

describe("matn va bo'lim", () => {
  const partial = { restUzs: 200_000, confirmed: true };
  it("«Qisman»: muddati bor, lekin qolgani bor; qarzdor qarzdorligicha qoladi", () => {
    expect(ledgerBucket({ state: "PAID", promise: null, partials: [partial] })).toBe("PARTIAL");
    expect(ledgerBucket({ state: "PAID", promise: null, partials: [] })).toBe("PAID");
    expect(ledgerBucket({ state: "DEBTOR", promise: null, partials: [partial] })).toBe("DEBTOR");
  });
  it("qarzga faqat ustoz kutayotgani kiradi", () => {
    expect(restTotal([partial, { restUzs: 100_000, confirmed: false }])).toBe(200_000);
  });
  it("izohdagi chegirma", () => {
    expect([isDiscountNote("Chegirma"), isDiscountNote(" chegirma, ukasi"), isDiscountNote("Naqd"), isDiscountNote(null)]).toEqual([true, true, false, false]);
  });
  it("o'quvchi va ota-onada bir xil son", () => {
    const text = { title: `Yana ${formatMoney(200_000)} qoldi`, sub: "Oylik toʻlovning bir qismi toʻlangan" };
    expect(restText(200_000)).toEqual(text);
    expect(paymentText({ level: "none", feeUzs: 500_000, coveredUntil: DEC.end, daysLeft: null, restUzs: 200_000 })).toEqual(text);
    expect(alsoRest(0)).toBeNull();
    const payment = {
      state: "PAID" as const,
      feeUzs: 500_000,
      coveredUntil: DEC.end,
      level: "none" as const,
      daysLeft: null,
      overdueDays: null,
      restUzs: 200_000,
    };
    const history = [{ ...DEC, amountUzs: 300_000, paidOn: DEC.start, restUzs: 200_000 }];
    expect(payStatusText({ monthlyFeeUzs: 500_000, payment, history })).toEqual({
      tone: "warn",
      title: `Yana ${formatMoney(200_000)} qoldi`,
      sub: `8-dekabr – 7-yanvar uchun ${formatMoney(300_000)} toʻlangan`,
    });
  });
});
