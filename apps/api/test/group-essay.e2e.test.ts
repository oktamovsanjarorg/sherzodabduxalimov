import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { NO_ESSAY_ERROR } from "@onatili/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp, login, parentTgId } from "./helpers";

const prisma = new PrismaClient();
const TG = { group: 900001001, online: 900001002, closed: 900001003, unread: 900001004, paid: 900001005 };
const ALL = [...Object.values(TG).map(BigInt), ...Object.values(TG).map(parentTgId)];
const GROUP = "E2E esse guruhi";
const TEXT = "Kitob insonning eng yaqin do'sti hisoblanadi. ".repeat(20);

async function cleanup() {
  await prisma.user.deleteMany({ where: { telegramId: { in: ALL } } });
  await prisma.group.deleteMany({ where: { name: GROUP } });
}

/** To'lovi kechikkan guruh o'quvchisi ham kuniga 1 ta AI esse tekshirtiradi; online/guruhsiz — avvalgidek bir martalik sinov */
describe("Guruh o'quvchisi: to'lov kechiksa ham kuniga 1 ta AI esse (e2e)", () => {
  let app: NestFastifyApplication;
  const env = { provider: process.env.AI_PROVIDER, key: process.env.DEEPSEEK_API_KEY, on: process.env.DEEPSEEK_ENABLED };
  const post = (headers: Record<string, string>, prompt: string) =>
    app.inject({ method: "POST", url: "/api/essays", headers, payload: { mode: "AI", prompt, text: TEXT } });
  const config = async (headers: Record<string, string>) => (await app.inject({ method: "GET", url: "/api/essays/config", headers })).json();

  beforeAll(async () => {
    await cleanup();
    // AI yoqilgan bo'lsin: tekshiruv navbatga tushadi, lekin worker yo'q — model chaqirilmaydi
    process.env.AI_PROVIDER = "deepseek";
    process.env.DEEPSEEK_API_KEY = "test-deepseek-key";
    process.env.DEEPSEEK_ENABLED = "1";
    app = await createApp();
  });
  afterAll(async () => {
    process.env.AI_PROVIDER = env.provider;
    process.env.DEEPSEEK_API_KEY = env.key;
    process.env.DEEPSEEK_ENABLED = env.on;
    await cleanup();
    await prisma.$disconnect();
    await app?.close();
  });

  it("guruhdagi, to'lovsiz o'quvchi: kuniga 1 ta, sinov cheklovi ishlamaydi", async () => {
    const g = await prisma.group.create({ data: { name: GROUP } });
    const s = await login(app, TG.group, "Guruhli", undefined, { paid: false });
    await prisma.studentProfile.update({ where: { userId: s.userId }, data: { groupId: g.id } });
    // Kecha ham yozgan (sinov allaqachon ishlatilgan bo'lsa ham) — bugun yana 1 ta mumkin
    await prisma.trialUse.create({ data: { userId: s.userId, kind: "ESSAY" } });
    expect(await config(s.headers)).toMatchObject({ aiDailyLimit: 1, aiUsedToday: 0, aiTrialUsed: false });
    expect((await post(s.headers, "Birinchi")).statusCode).toBe(201);
    const second = await post(s.headers, "Ikkinchi");
    expect(second.statusCode).toBe(409);
    expect(second.json().message).toContain("kuniga 1 ta");
  });

  it("online (guruhsiz), to'lovsiz o'quvchi: avvalgidek bir martalik sinov", async () => {
    const s = await login(app, TG.online, "Onlayn", undefined, { paid: false });
    expect(await config(s.headers)).toMatchObject({ aiDailyLimit: 2, aiTrialUsed: false });
    expect((await post(s.headers, "Birinchi")).statusCode).toBe(201);
    // Ilova buni oldindan biladi: yo'q bepul tekshiruvni va'da qilmaydi
    expect(await config(s.headers)).toMatchObject({ aiTrialUsed: true });
    const today = await app.inject({ method: "GET", url: "/api/me/today", headers: s.headers });
    expect(today.json().essay.trialUsed).toBe(true);
    expect((await post(s.headers, "Ikkinchi")).statusCode).toBe(403);
  });

  it("sinov ishlatilgan: ustozga pullik yuborish ochiq, uni o'chirish bepul AI'ni qaytarmaydi", async () => {
    const s = await login(app, TG.paid, "Pullik", undefined, { paid: false });
    const keys = ["essay", "billing"];
    const before = await prisma.appSetting.findMany({ where: { key: { in: keys } } });
    await prisma.appSetting.deleteMany({ where: { key: { in: keys } } });
    await prisma.appSetting.createMany({
      data: [
        { key: "essay", value: { priceUzs: 10_000 } },
        { key: "billing", value: { number: "8600123456784417", holder: "Test", note: null } },
      ],
    });
    const teacher = () => app.inject({ method: "POST", url: "/api/essays", headers: s.headers, payload: { mode: "TEACHER", prompt: "Pullik" } });
    try {
      // Pullik esse bepul AI huquqini ham sarflamaydi
      expect((await teacher()).statusCode).toBe(201);
      expect(await config(s.headers)).toMatchObject({ aiTrialUsed: false, teacherPriceUzs: 10_000 });
      expect((await post(s.headers, "Birinchi")).statusCode).toBe(201);
      const paid = await teacher();
      expect(paid.statusCode).toBe(201);
      expect((await app.inject({ method: "DELETE", url: `/api/essays/${paid.json().id}`, headers: s.headers })).statusCode).toBe(200);
      expect((await config(s.headers)).aiTrialUsed).toBe(true);
      expect((await post(s.headers, "Ikkinchi")).statusCode).toBe(403);
    } finally {
      await prisma.appSetting.deleteMany({ where: { key: { in: keys } } });
      await prisma.appSetting.createMany({ data: before.map((b) => ({ key: b.key, value: b.value ?? {} })) });
    }
  });

  it("yagona urinishda varaqdan matn topilmagan bo'lsa, sinov qaytadi; tekshirilgach yana yopiladi", async () => {
    const s = await login(app, TG.unread, "Xira", undefined, { paid: false });
    const first = (await post(s.headers, "Birinchi")).json();
    await prisma.essay.update({ where: { id: first.id }, data: { status: "AI_FAILED", error: NO_ESSAY_ERROR } });
    expect(await config(s.headers)).toMatchObject({ aiTrialUsed: false });
    expect((await post(s.headers, "Ikkinchi")).statusCode).toBe(201);
    expect((await config(s.headers)).aiTrialUsed).toBe(true);
    expect((await post(s.headers, "Uchinchi")).statusCode).toBe(403);
  });

  it("ustoz «yopiq» qilgan guruh o'quvchisiga imtiyoz yo'q", async () => {
    const g = await prisma.group.findFirstOrThrow({ where: { name: GROUP } });
    const s = await login(app, TG.closed, "Yopiq", undefined, { paid: false });
    await prisma.studentProfile.update({ where: { userId: s.userId }, data: { groupId: g.id, accessMode: "CLOSED" } });
    expect((await post(s.headers, "Birinchi")).statusCode).toBe(201);
    expect((await post(s.headers, "Ikkinchi")).statusCode).toBe(403);
  });
});
