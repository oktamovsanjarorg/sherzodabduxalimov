import { describe, expect, it } from "vitest";
import { dayWith, formatDay, formatMoney, formatPhone, formatWhen, maskPhone } from "./format";

// 2026-12-18 14:02 Toshkent = 09:02 UTC
const NOW = Date.UTC(2026, 11, 18, 9, 2);

describe("format", () => {
  it("gap ichidagi sana: yaqin sanada yil yozilmaydi", () => {
    expect(dayWith("2026-12-10", "dan", "2026-12-25")).toBe("10-dekabrdan");
    expect(dayWith("2027-01-10", "gacha", "2026-12-25")).toBe("10-yanvargacha");
    expect(dayWith("2025-03-03", "dan", "2026-12-25")).toBe("2025-yil 3-martdan");
  });

  it("sana: shu yil, hafta kuni, boshqa yil", () => {
    expect(formatDay("2026-12-16", { today: "2026-12-18" })).toBe("16-dekabr");
    expect(formatDay("2026-12-16", { today: "2026-12-18", weekday: true })).toBe("Chorshanba, 16-dekabr");
    expect(formatDay("2025-12-16", { today: "2026-12-18" })).toBe("16-dekabr, 2025");
  });
  it("vaqt: bugun, kecha, oldingi kun, boshqa yil", () => {
    expect(formatWhen(NOW, NOW)).toBe("Bugun 14:02");
    expect(formatWhen(Date.UTC(2026, 11, 17, 13, 20), NOW)).toBe("Kecha 18:20");
    expect(formatWhen(Date.UTC(2026, 11, 16, 9, 2), NOW)).toBe("16-dekabr, 14:02");
    expect(formatWhen(Date.UTC(2025, 11, 16, 9, 2), NOW)).toBe("16-dekabr, 2025");
    // Toshkent yarim tunidan keyin (UTC bo'yicha hali kecha)
    expect(formatWhen(Date.UTC(2026, 11, 17, 20, 0), NOW)).toBe("Bugun 01:00");
  });
  it("pul: uzilmas bo'shliq, tiyinsiz", () => {
    expect(formatMoney(350000)).toBe("350\u00a0000\u00a0soʻm");
    expect(formatMoney(1234567.6)).toBe("1\u00a0234\u00a0568\u00a0soʻm");
    expect(formatMoney(0)).toBe("0\u00a0soʻm");
  });
  it("telefon", () => {
    expect(formatPhone("+998901234567")).toBe("+998 90 123 45 67");
    expect(formatPhone("90 123 45 67")).toBe("+998 90 123 45 67");
    expect(formatPhone("901234567", true)).toBe("…45 67");
    expect(formatPhone("12345")).toBe("12345");
  });
  it("telefon: o'rtasi yashirin", () => {
    expect(maskPhone("+998901231000")).toBe("+998 90 ••• 10 00");
    expect(maskPhone("901231000")).toBe("••• 10 00");
    expect(maskPhone("123")).toBe("123");
  });
});
