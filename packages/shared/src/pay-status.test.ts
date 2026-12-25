import { describe, expect, it } from "vitest";
import type { MyOfflineBilling, PaidPeriod } from "./billing-types";
import type { OfflinePayState } from "./offline-status";
import { paidThrough, payStatusText, reasonText, rejectedText } from "./pay-status";
import { paymentNotice } from "./today-types";

const TODAY = "2026-12-25";
const paid = (start: string, end: string): PaidPeriod => ({ start, end, amountUzs: 350_000, paidOn: start });
const view = (state: OfflinePayState, coveredUntil: string | null, over: Partial<MyOfflineBilling> = {}) => ({
  monthlyFeeUzs: 350_000,
  payment: { state, feeUzs: 350_000, coveredUntil, ...paymentNotice({ state, coveredUntil }, TODAY) },
  history: [],
  ...over,
});

describe("payStatusText", () => {
  it("muddati o'tgan: Sanjar tasdiqlagan matn, qizil", () => {
    expect(payStatusText(view("DEBTOR", "2026-12-10"))).toEqual({
      tone: "bad",
      title: "350 000 soʻm toʻlashingiz kerak",
      sub: "Toʻlov muddati 10-dekabrda tugagan",
    });
  });

  it("muhlat ichida: matn o'sha, sariq", () => {
    expect(payStatusText(view("DUE", "2026-12-22"))).toMatchObject({ tone: "warn", sub: "Toʻlov muddati 22-dekabrda tugagan" });
  });

  it("hech to'lamagan qarzdor va narxi noma'lum: tugal gap", () => {
    expect(payStatusText(view("DEBTOR", null, { monthlyFeeUzs: null }))).toEqual({
      tone: "bad",
      title: "Oylik toʻlovni toʻlashingiz kerak",
      sub: "Toʻlov muddati oʻtib ketgan",
    });
  });

  it("to'lagan: yashil, keyingi to'lov kuni (yil almashsa ham)", () => {
    expect(payStatusText(view("PAID", "2027-01-10"))).toEqual({ tone: "ok", title: "10-yanvargacha toʻlangan", sub: "Keyingi toʻlov kuni: 11-yanvar" });
    expect(payStatusText(view("PAID", "2026-12-31"))?.sub).toBe("Keyingi toʻlov kuni: 1-yanvar");
  });

  it("oldindan to'langan keyingi davr ham hisobda; oraliq uzilgan bo'lsa yo'q", () => {
    const now = paid("2026-12-11", "2027-01-10");
    expect(payStatusText(view("PAID", "2027-01-10", { history: [paid("2027-01-11", "2027-02-10"), now] }))?.title).toBe("10-fevralgacha toʻlangan");
    expect(paidThrough("2027-01-10", [paid("2027-02-11", "2027-03-10"), now])).toBe("2027-01-10");
  });

  it("bepul, yangi o'quvchi va eski server javobi", () => {
    expect(payStatusText({ monthlyFeeUzs: 0 })).toMatchObject({ tone: "ok", title: "Siz bepul oʻqiysiz" });
    expect(payStatusText(view("NEW", null))).toMatchObject({ tone: "none", title: "Toʻlov hali kiritilmagan" });
    expect(payStatusText(view("NO_START", null))?.tone).toBe("none");
    expect(payStatusText({ monthlyFeeUzs: 350_000 })).toBeNull();
  });
});

describe("rejectedText", () => {
  it("sababi tepada, tasdiqlangan matn bilan", () => {
    expect(rejectedText("Rasm xira")).toEqual({ title: "Chekingiz qabul qilinmadi: rasm xira.", sub: "Tiniqroq rasm bilan qayta yuboring." });
    expect(rejectedText(null)).toEqual({ title: "Chekingiz qabul qilinmadi.", sub: "Tiniqroq rasm bilan qayta yuboring." });
  });

  it("sabab rasmda emas yoki toʻlov bekor qilingan: boshqa yoʻl koʻrsatiladi", () => {
    expect(rejectedText("Summa toʻliq emas.")).toEqual({ title: "Chekingiz qabul qilinmadi: summa toʻliq emas.", sub: "Tekshirib, chekni qayta yuboring." });
    expect(rejectedText("Bekor qilindi: Pul qaytarildi")).toEqual({
      title: "Toʻlovingiz bekor qilindi: pul qaytarildi.",
      sub: "Savolingiz boʻlsa, ustozga yozing.",
    });
  });

  it("qisqartma va boʻsh sabab", () => {
    expect(reasonText("PDF ochilmadi")).toBe("PDF ochilmadi");
    expect(reasonText(" . ")).toBeNull();
  });
});
