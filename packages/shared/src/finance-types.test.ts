import { describe, expect, it } from "vitest";
import { DEFAULT_PRICES, expenseInput, spentFromBalances, usageCost } from "./finance-types";

describe("hisob-kitob", () => {
  it("token narxi: keshdan o'qilgani arzon, narx yo'q — null", () => {
    const p = DEFAULT_PRICES["deepseek-flash"];
    // 1 mln kirish (200k keshdan), 500k chiqish
    expect(usageCost({ inputTokens: 1_000_000, cachedTokens: 200_000, outputTokens: 500_000 }, p)).toBeCloseTo(0.8 * 0.14 + 0.2 * 0.0028 + 0.5 * 0.28, 6);
    expect(usageCost({ inputTokens: 10, cachedTokens: 0, outputTokens: 10 }, undefined)).toBeNull();
  });
  it("qoldiqdan haqiqiy sarf: to'ldirish sarf emas", () => {
    expect(spentFromBalances([5, 4.5, 4, 14, 13.2])).toBeCloseTo(1.8, 6);
    expect(spentFromBalances([3])).toBe(0);
  });
  it("chiqim kiritish tekshiruvi", () => {
    expect(expenseInput.safeParse({ date: "2026-12-09", category: "AI", amount: 10, currency: "USD", provider: "openai" }).success).toBe(true);
    expect(expenseInput.safeParse({ date: "2026-12-09", category: "AI", amount: 0, currency: "USD" }).success).toBe(false);
  });
});
