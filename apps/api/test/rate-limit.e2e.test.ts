import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp, initData } from "./helpers";

const prisma = new PrismaClient();
const FIRST_ID = 900003000;
const IDS = Array.from({ length: 110 }, (_, i) => FIRST_ID + i);

const cleanup = () => prisma.user.deleteMany({ where: { telegramId: { in: IDS.map(BigInt) } } });

describe("So'rovlar chegarasi (rate limit)", () => {
  let app: NestFastifyApplication;
  beforeAll(async () => {
    await cleanup();
    app = await createApp([], { rateLimit: true });
  });
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
    await app?.close();
  });

  const post = async (url: string, ip: string, payload: object) =>
    (await app.inject({ method: "POST", url, headers: { "x-real-ip": ip }, payload })).statusCode;
  const enter = (id: number, ip: string) => post("/api/auth/telegram", ip, { initData: initData({ id, first_name: "Test" }) });
  const times = async (n: number, f: () => Promise<number>) => {
    const codes: number[] = [];
    for (let i = 0; i < n; i++) codes.push(await f());
    return codes;
  };

  it("bitta IP'dan 100 xil foydalanuvchi bir daqiqada kiradi", async () => {
    const codes: number[] = [];
    for (const id of IDS.slice(0, 100)) codes.push(await enter(id, "10.9.1.1"));
    expect(codes).toEqual(Array(100).fill(200));
  });

  it("bitta foydalanuvchi 31-urinishda 429 oladi, IP almashtirsa ham; shu IP'dagi boshqalar kiraveradi", async () => {
    const id = IDS[100];
    expect(await times(30, () => enter(id, "10.9.2.1"))).toEqual(Array(30).fill(200));
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/telegram",
      headers: { "x-real-ip": "10.9.2.1" },
      payload: { initData: initData({ id, first_name: "Test" }) },
    });
    expect(res.statusCode).toBe(429);
    expect(res.json().message).toContain("Juda ko'p so'rov");
    expect(Number(res.headers["retry-after"])).toBeGreaterThan(0);
    expect(await enter(id, "10.9.2.2")).toBe(429);
    expect(await enter(IDS[101], "10.9.2.1")).toBe(200);
  });

  it("soxta imzo birovning chegarasini to'ldirmaydi", async () => {
    const id = IDS[102];
    const fake = { initData: initData({ id, first_name: "Test" }, "1:WRONG") };
    expect(await times(35, () => post("/api/auth/telegram", "10.9.3.1", fake))).toEqual(Array(35).fill(401));
    expect(await enter(id, "10.9.3.1")).toBe(200);
  });

  it("Telegram orqali kirish: bitta IP'dan 301-so'rov to'xtatiladi, boshqa IP'ga ta'sir qilmaydi", async () => {
    const hit = (ip: string) => post("/api/auth/telegram", ip, { initData: "x" });
    expect(await times(300, () => hit("10.9.4.1"))).toEqual(Array(300).fill(401));
    expect(await hit("10.9.4.1")).toBe(429);
    expect(await hit("10.9.4.2")).toBe(401);
    expect((await app.inject({ method: "GET", url: "/api/health", headers: { "x-real-ip": "10.9.4.1" } })).statusCode).toBe(200);
  });

  it("admin-link: 31-urinishda 429, manzilni boshqacha yozish ham aylanib o'tmaydi", async () => {
    const hit = (url = "/api/auth/admin-link") => post(url, "10.9.5.1", { token: "x".repeat(43) });
    expect(await times(30, () => hit())).toEqual(Array(30).fill(401));
    expect(await hit()).toBe(429);
    expect(await hit("/api/auth/admin%2Dlink")).toBe(429);
    // Alohida hisob: havola chegarasi tugagan IP'dan Telegram orqali kirish ishlayveradi
    expect(await enter(IDS[103], "10.9.5.1")).toBe(200);
  });

  it("oddiy so'rovlar kirish chegarasini yemaydi", async () => {
    await times(40, async () => (await app.inject({ method: "GET", url: "/api/me", headers: { "x-real-ip": "10.9.6.1" } })).statusCode);
    expect(await post("/api/auth/admin-link", "10.9.6.1", { token: "x".repeat(43) })).toBe(401);
  });
});
