import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createApp } from "./helpers";

describe("POST /api/client-errors (e2e)", () => {
  let app: NestFastifyApplication;
  beforeAll(async () => {
    app = await createApp();
  });
  afterAll(async () => {
    // Test juda tez tugaydi: navbatlar Redis'ga ulanib ulgurmay yopilsa «Connection is closed» (2026-12-22 CI yiqildi, deploy to'xtadi)
    await new Promise((r) => setTimeout(r, 1000));
    await app.close();
  });

  const post = (payload: unknown, ip: string) =>
    app.inject({ method: "POST", url: "/api/client-errors", payload: payload as object, headers: { "x-real-ip": ip } });
  const body = (n: number) => ({ app: "miniapp", message: `Xato ${n}`, page: "/lessons", version: "abc1234", stack: "Error: x\n at a" });

  it("kirishsiz qabul qiladi va logga yozadi; takrorlar va 5 tadan ortig'i tashlanadi", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    for (let i = 0; i < 8; i++) expect((await post(body(i), "10.0.0.1")).statusCode).toBe(204);
    expect((await post(body(0), "10.0.0.2")).statusCode).toBe(204);
    const lines = spy.mock.calls.map((c) => String(c[0])).filter((l) => l.startsWith("[client-error]"));
    spy.mockRestore();
    expect(lines).toHaveLength(6); // 10.0.0.1: 5 ta, 10.0.0.2: 1 ta
    expect(lines[0]).toContain("app=miniapp v=abc1234 page=/lessons Xato 0");
  });

  it("noto'g'ri tana yozilmaydi", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await post({ app: "x" }, "10.0.0.3")).statusCode).toBe(204);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});
