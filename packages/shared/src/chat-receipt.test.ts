import { describe, expect, it } from "vitest";
import { receiptAcceptInput, type ReceiptDue, senderNote, splitReceipt } from "./chat-receipt";

const due = (amountUzs: number | null, over: Partial<ReceiptDue> = {}): ReceiptDue => ({
  kind: "PERIOD",
  month: "2026-12",
  start: "2026-12-08",
  end: "2027-01-07",
  amountUzs,
  ...over,
});
const split = (total: number, ...dues: ReceiptDue[]) =>
  splitReceipt(
    total,
    dues.map((d, i) => ({ studentId: `s${i + 1}`, due: d })),
  )?.map((l) => [l.studentId, l.amountUzs, l.end]);

describe("Ota-ona cheki", () => {
  it("bitta farzand: toʻliq, kam va bir necha oylik", () => {
    expect(split(500_000, due(500_000))).toEqual([["s1", 500_000, "2027-01-07"]]);
    expect(split(300_000, due(500_000))).toEqual([["s1", 300_000, "2027-01-07"]]);
    expect(split(1_000_000, due(500_000))).toEqual([["s1", 1_000_000, "2027-02-07"]]);
    expect(split(700_000, due(500_000))).toEqual([["s1", 700_000, "2027-01-07"]]);
    expect(split(400_000, due(null))).toEqual([["s1", 400_000, "2027-01-07"]]);
  });

  it("bir nechta farzand: har biri oʻz narxini oladi, yetmasa oxirgisi qisman", () => {
    expect(split(900_000, due(500_000), due(400_000))?.map((x) => x[1])).toEqual([500_000, 400_000]);
    expect(split(700_000, due(500_000), due(400_000))?.map((x) => x[1])).toEqual([500_000, 200_000]);
    expect(split(400_000, due(500_000), due(400_000))).toEqual([["s1", 400_000, "2027-01-07"]]);
    expect(split(1_800_000, due(500_000), due(400_000))).toEqual([
      ["s1", 1_000_000, "2027-02-07"],
      ["s2", 800_000, "2027-02-07"],
    ]);
    expect(split(900_000, due(500_000), due(null))).toBeUndefined();
  });

  it("qolgan pul choʻzilmaydi", () => {
    expect(split(400_000, due(200_000, { kind: "REST" }))).toEqual([["s1", 400_000, "2027-01-07"]]);
  });

  it("bir oʻquvchi ikki marta kelmaydi", () => {
    const line = { studentId: "s1", ...due(500_000), amountUzs: 500_000 };
    expect(receiptAcceptInput.safeParse({ lines: [line] }).success).toBe(true);
    expect(receiptAcceptInput.safeParse({ lines: [line, line] }).success).toBe(false);
    expect(receiptAcceptInput.safeParse({ lines: [] }).success).toBe(false);
  });

  it("kim yuborgani", () => {
    expect(senderNote("Dilnozaning onasi", 1)).toBe("Dilnozaning onasi");
    expect(senderNote("Dilnoza va Feruzaning onasi", 2)).toBe("2 oʻquvchining onasi");
    expect(senderNote("Dilnoza va Feruzaning ota-onasi", 2)).toBe("2 oʻquvchining ota-onasi");
    expect(senderNote(null, 0)).toBeNull();
  });
});
