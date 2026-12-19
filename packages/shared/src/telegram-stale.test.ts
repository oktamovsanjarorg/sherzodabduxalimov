import { describe, expect, it } from "vitest";
import { isStaleMessageError } from "./telegram-stale";

describe("isStaleMessageError", () => {
  it("o'chirilgan va o'zgarmagan xabarni taniydi", () => {
    expect(isStaleMessageError({ description: "Bad Request: message to edit not found" })).toBe(true);
    expect(isStaleMessageError(new Error("Bad Request: message is not modified: specified new message content..."))).toBe(true);
  });
  it("haqiqiy xatoni yutmaydi", () => {
    expect(isStaleMessageError({ description: "Forbidden: bot was blocked by the user" })).toBe(false);
    expect(isStaleMessageError(new Error("fetch failed"))).toBe(false);
    expect(isStaleMessageError(null)).toBe(false);
  });
});
