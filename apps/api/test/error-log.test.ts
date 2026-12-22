import { describe, expect, it } from "vitest";
import { BadRequestException } from "@nestjs/common";
import { formatBadRequest, formatServerError } from "../src/common/error-log.filter";
import { isRecordGone } from "../src/common/record-gone";

describe("500 xato logi", () => {
  it("usul, yo'l, foydalanuvchi va stack bitta qatorda; query va tana yo'q", () => {
    const line = formatServerError({ method: "POST", url: "/api/essays/5?phone=998901234567", user: { sub: "u1" } }, new Error("boom"));
    expect(line).not.toContain("\n");
    expect(line).toContain("[500] POST /api/essays/5 user=u1 ");
    expect(line).toContain("boom");
    expect(line).toContain("error-log.test");
    expect(line).not.toContain("998901234567");
  });
  it("kirmagan foydalanuvchi va Error bo'lmagan xato", () => {
    expect(formatServerError({ method: "GET", url: "/api/x" }, "yomon")).toBe("[500] GET /api/x user=- yomon");
  });
});

describe("400 logi", () => {
  it("yo'l, maydon va sabab; query va telefon raqami yo'q", () => {
    const e = new BadRequestException({ message: "Raqam 998901234567 notoʻgʻri", field: "phone" });
    expect(formatBadRequest({ method: "PUT", url: "/api/x?phone=998901234567", user: { sub: "u1" } }, e)).toBe(
      "[400] PUT /api/x user=u1 field=phone Raqam *** notoʻgʻri",
    );
    expect(formatBadRequest(undefined, new BadRequestException("Kelajak"))).toBe("[400] ? - user=- field=- Kelajak");
  });
});

describe("isRecordGone", () => {
  it("faqat P2025", () => {
    expect(isRecordGone({ code: "P2025" })).toBe(true);
    expect(isRecordGone({ code: "P2002" })).toBe(false);
    expect(isRecordGone(new Error("x"))).toBe(false);
  });
});
