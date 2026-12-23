import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { BOT_KEY, GREETING, SEEN_KEY, sendGreeting } from "../src/greeting/greeting";
import { OWNER, createApp, login } from "./helpers";

const prisma = new PrismaClient();
const TG = { target: 900003401, other: 900003402, student: 900003403 };
const clearKeys = () => prisma.appSetting.deleteMany({ where: { key: { in: [SEEN_KEY, BOT_KEY] } } });
async function cleanup() {
  await clearKeys();
  await prisma.user.deleteMany({ where: { telegramId: { in: Object.values(TG).map(BigInt) } } });
}
const at = (iso: string) => new Date(`${iso}+05:00`);

describe("Tabrik daftari: bitta ustozga, bir marta (e2e)", () => {
  let app: NestFastifyApplication;
  beforeAll(async () => {
    await cleanup();
    await prisma.user.create({ data: { id: GREETING.userId, telegramId: BigInt(TG.target), firstName: "Ustoz", role: "TEACHER" } });
    app = await createApp();
  });
  beforeEach(clearKeys);
  afterEach(() => void vi.useRealTimers());
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
    await app?.close();
  });

  const clock = (iso: string) => vi.useFakeTimers({ toFake: ["Date"], now: at(iso) });
  const open = async (h: Record<string, string>) => (await app.inject({ method: "GET", url: "/api/admin/greeting", headers: h })).json().open;
  const seen = (h: Record<string, string>) => app.inject({ method: "POST", url: "/api/admin/greeting/seen", headers: h });

  it("faqat muddat ichida ochiladi: 27-dekabr yo'q, 28-dekabr va 3-yanvar bor, 4-yanvar yo'q", async () => {
    for (const [iso, want] of [
      ["2026-12-27T23:59:00", false],
      ["2026-12-28T00:00:00", true],
      ["2027-01-03T23:59:00", true],
      ["2027-01-04T00:00:00", false],
    ] as const) {
      clock(iso);
      const { headers } = await login(app, TG.target, "Ustoz");
      expect(await open(headers), iso).toBe(want);
      vi.useRealTimers();
    }
  });

  it("boshqa egaga ochilmaydi va uning «ko'rdim»i hech narsani o'zgartirmaydi; o'quvchiga taqiqlangan", async () => {
    clock("2026-12-28T10:00:00");
    const target = await login(app, TG.target, "Ustoz");
    const other = await login(app, TG.other, "Ega", OWNER);
    const student = await login(app, TG.student, "Oquvchi");
    expect(other.role).toBe("TEACHER");
    expect(await open(other.headers)).toBe(false);
    expect((await seen(other.headers)).statusCode).toBeLessThan(300);
    expect(await open(target.headers)).toBe(true);
    expect((await app.inject({ method: "GET", url: "/api/admin/greeting", headers: student.headers })).statusCode).toBe(403);
  });

  it("oxirigacha o'qilgach qayta chiqmaydi, bot ham yozmaydi", async () => {
    clock("2026-12-28T07:00:00");
    const { headers } = await login(app, TG.target, "Ustoz");
    await seen(headers);
    expect(await open(headers)).toBe(false);
    const send = vi.fn(async () => undefined);
    expect(await sendGreeting(prisma, send, undefined, at("2026-12-28T09:00:00"))).toBe(false);
    expect(send).not.toHaveBeenCalled();
  });

  it("bot: 28-dekabr 08:00 dan, faqat unga va bir marta; navbat xatosida keyingi soatda qayta urinadi", async () => {
    const send = vi.fn(async (_chat: string, _text: string, _button?: unknown) => undefined);
    const run = (iso: string, s = send) => sendGreeting(prisma, s, "https://app.test", at(iso));
    expect(await run("2026-12-28T07:59:00")).toBe(false);
    await expect(run("2026-12-28T08:00:00", vi.fn().mockRejectedValue(new Error("redis")))).rejects.toThrow("redis");
    expect(await run("2026-12-28T09:00:00")).toBe(true);
    expect(await run("2026-12-28T10:00:00")).toBe(false);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0]).toBe(String(TG.target));
    expect(send.mock.calls[0][2]).toEqual({ text: "Daftarni ochish", webAppUrl: "https://app.test" });
    await clearKeys();
    expect(await run("2026-12-28T22:00:00")).toBe(false);
  });
});
