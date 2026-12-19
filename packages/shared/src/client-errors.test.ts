import { describe, expect, it } from "vitest";
import { buildClientError, clientErrorKey, clientErrorSchema, ErrorThrottle, safePagePath } from "./client-errors";

describe("client-errors", () => {
  it("sahifadan query va # olib tashlanadi", () => {
    expect(safePagePath("https://x.uz/admin/students?token=sir#tgWebAppData=abc")).toBe("/admin/students");
    expect(safePagePath("/lessons?a=1")).toBe("/lessons");
  });

  it("xato tanasi cheklanadi va sxemadan o'tadi", () => {
    const err = new Error("x".repeat(900));
    const b = buildClientError("miniapp", err, "https://a.uz/p?q=1", "abc1234");
    expect(b.message.length).toBeLessThanOrEqual(500);
    expect(clientErrorSchema.safeParse(b).success).toBe(true);
    expect(buildClientError("admin", "matn", "/a", "v").message).toBe("matn");
  });

  it("daqiqasiga 5 ta va takrorlar birlashtiriladi", () => {
    const t = new ErrorThrottle();
    expect(t.allow("a", 0)).toBe(true);
    expect(t.allow("a", 1000)).toBe(false); // takror
    for (const k of ["b", "c", "d", "e"]) expect(t.allow(k, 2000)).toBe(true);
    expect(t.allow("f", 3000)).toBe(false); // chegara
    expect(t.allow("f", 61_000)).toBe(true); // oyna o'tdi
    expect(t.allow("a", 63_000)).toBe(true);
  });

  it("kalit sahifa va xabarga bog'liq", () => {
    const base = { app: "admin" as const, message: "m", page: "/a" };
    expect(clientErrorKey(base)).not.toBe(clientErrorKey({ ...base, page: "/b" }));
  });
});
