import { describe, expect, it } from "vitest";
import { quietUntil } from "./quiet-hours";

const at = (s: string) => Date.parse(`${s}+05:00`);
const iso = (d: Date | null) => d && new Date(d.getTime() + 5 * 3600_000).toISOString().slice(0, 16);

describe("tinch soat (Toshkent 21:00–08:00)", () => {
  it("kunduzi taklif yo'q", () => {
    expect(quietUntil(at("2026-12-25T08:00:00"))).toBeNull();
    expect(quietUntil(at("2026-12-25T20:59:59"))).toBeNull();
  });
  it("kechqurun: ertangi 08:00, oy va yil oxirida ham", () => {
    expect(iso(quietUntil(at("2026-12-25T21:00:00")))).toBe("2026-12-26T08:00");
    expect(iso(quietUntil(at("2026-12-31T23:30:00")))).toBe("2027-01-01T08:00");
  });
  it("yarim tundan keyin: shu kunning 08:00 i", () => {
    expect(iso(quietUntil(at("2026-12-26T00:10:00")))).toBe("2026-12-26T08:00");
    expect(iso(quietUntil(at("2026-12-26T07:59:00")))).toBe("2026-12-26T08:00");
  });
});
