import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { addMonths, currentMonth, monthName, otherMonthsLine, periodEndFor, tashkentToday, type MonthIncome } from "@onatili/shared";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { OWNER, createApp, login, parentTgId } from "./helpers";

// Kurs saytdan (cbu.uz) olinadi: sayt javob bermasa Hisob-kitob 10 s kutadi va test yiqilardi (2026-12-28)
vi.mock("../src/finance/usd-rate", () => ({ cbuUsdRate: async () => 12_000 }));

const prisma = new PrismaClient();
const TG = { owner: 900001401, late: 900001402, ahead: 900001403, three: 900001404, discount: 900001405, receipt: 900001406 };
type Who = Exclude<keyof typeof TG, "owner">;
const TAG = "E2E-tushum";
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 1)]);
const today = tashkentToday();
const month = currentMonth();
/** Shu oyning 1-kunidan n oy keyingi oyning 1-kuni */
const first = (n: number) => addMonths(`${month}-01`, n);
const mon = (n: number) => first(n).slice(0, 7);

async function cleanup() {
  const ids = Object.values(TG);
  const users = await prisma.user.findMany({ where: { telegramId: { in: [...ids.map(BigInt), ...ids.map(parentTgId)] } }, select: { id: true } });
  await prisma.payment.deleteMany({ where: { userId: { in: users.map((u) => u.id) } } });
  await prisma.user.deleteMany({ where: { id: { in: users.map((u) => u.id) } } });
  await prisma.group.deleteMany({ where: { name: { startsWith: TAG } } });
}

describe("oy tushumi: pul oʻz oyida, hamma joyda bir xil (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  let R: Record<string, string>;
  let groupId = "";
  const id = {} as Record<Who, string>;
  const req = (method: "GET" | "POST" | "PUT" | "PATCH", url: string, payload?: object) => app.inject({ method, url: `/api${url}`, headers: H, payload });
  const income = async (m = month, group = groupId): Promise<MonthIncome> =>
    (await req("GET", `/admin/offline-payments/income?month=${m}&groupId=${group}`)).json();
  const pay = (who: Who, start: string, months: number, amountUzs?: number, extra: object = {}) =>
    req("PUT", "/admin/offline-payments", {
      studentId: id[who],
      periodStart: start,
      periodEnd: periodEndFor(start, months),
      paidOn: today,
      amountUzs,
      ...extra,
    });

  beforeAll(async () => {
    await cleanup();
    app = await createApp();
    H = (await login(app, TG.owner, "Ega", OWNER)).headers;
    groupId = (await req("POST", "/admin/groups", { name: `${TAG} guruh` })).json().id;
    await req("PATCH", `/admin/offline-payments/groups/${groupId}/fee`, { monthlyFeeUzs: 500_000 });
    for (const who of Object.keys(TG).filter((k) => k !== "owner") as Who[]) {
      const { headers } = await login(app, TG[who], who, undefined, { paid: false });
      if (who === "receipt") R = headers;
      id[who] = (await prisma.studentProfile.findFirstOrThrow({ where: { user: { telegramId: BigInt(TG[who]) } } })).id;
    }
    await req("POST", `/admin/groups/${groupId}/students`, { studentIds: Object.values(id) });
  });
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
    await app?.close();
  });

  it("oʻtgan oy uchun kech kiritilgan pul oʻtgan oyniki, shu oyda faqat izohda", async () => {
    expect((await pay("late", first(-1), 1, 500_000)).statusCode).toBe(200);
    expect(await income()).toMatchObject({ groupsUzs: 0, totalUzs: 0, otherMonths: [{ month: mon(-1), amountUzs: 500_000 }] });
    expect(otherMonthsLine(await income())).toContain(`${monthName(mon(-1))} uchun`);
    expect(await income(mon(-1))).toMatchObject({ totalUzs: 500_000, otherMonths: [] });
  });

  it("oldindan toʻlangan pul keyingi oyniki", async () => {
    expect((await pay("ahead", first(1), 1, 500_000)).statusCode).toBe(200);
    expect(await income()).toMatchObject({
      totalUzs: 0,
      otherMonths: [
        { month: mon(-1), amountUzs: 500_000 },
        { month: mon(1), amountUzs: 500_000 },
      ],
    });
    expect((await income(mon(1))).totalUzs).toBe(500_000);
  });

  it("3 oylik toʻlov: har oyda oʻz ulushi, jami bir marta", async () => {
    expect((await pay("three", first(0), 3, 1_500_000)).statusCode).toBe(200);
    expect((await income()).totalUzs).toBe(500_000);
    expect((await income(mon(1))).totalUzs).toBe(1_000_000); // oldindan toʻlagani bilan
    expect((await income(mon(2))).totalUzs).toBe(500_000);
    expect((await income(mon(3))).totalUzs).toBe(0);
  });

  it("chegirma: haqiqatda olingan summa qoʻshiladi, guruh narxi emas", async () => {
    await req("PATCH", `/admin/offline-payments/students/${id.discount}/fee`, { feeUzs: 300_000 });
    expect((await pay("discount", first(0), 1)).statusCode).toBe(200); // summa yozilmasa oʻquvchining oʻz narxi
    expect((await income()).totalUzs).toBe(800_000);
  });

  it("chek orqali toʻlov bir marta sanaladi: oylik yozuvi bor, online obunaga qoʻshilmaydi", async () => {
    const before = await income(month, "");
    const sent = await app.inject({ method: "POST", url: "/api/billing/payments?group=1", headers: { ...R, "content-type": "image/jpeg" }, payload: JPEG });
    expect(sent.statusCode).toBe(201);
    const p = await prisma.payment.findFirstOrThrow({ where: { user: { telegramId: BigInt(TG.receipt) }, status: "PENDING" } });
    expect((await req("POST", `/admin/payments/${p.id}/approve`)).statusCode).toBe(200);
    expect((await income()).totalUzs).toBe(1_300_000);
    const after = await income(month, "");
    expect(after.totalUzs - before.totalUzs).toBe(500_000);
    expect(after.onlineUzs).toBe(before.onlineUzs);
  });

  it("Toʻlovlar, Statistika, Tahlil va Hisob-kitob bir xil son beradi", async () => {
    const mine = await income(month, "");
    const stats = (await req("GET", `/admin/stats?month=${month}`)).json();
    expect(stats.income.months[5]).toEqual(mine);
    expect(stats.income.months[4]).toEqual(await income(mon(-1), ""));
    const d = (await req("GET", `/admin/stats/payments?month=${month}`)).json();
    expect(d.income).toEqual(mine);
    expect(d.total.collectedUzs).toBe(mine.totalUzs);
    expect(d.history.at(-1)).toMatchObject({ month: mon(-1), collectedUzs: (await income(mon(-1), "")).groupsUzs });
    const finance = (await req("GET", `/admin/finance?month=${month}`)).json();
    expect(finance.months.at(-1).essays).toBe(mine.essaysUzs);
  });

  it("juda kichik summa faqat tasdiqlansa yoziladi; notoʻgʻri oy 400", async () => {
    expect((await pay("late", first(0), 1, 1)).statusCode).toBe(400);
    expect((await pay("late", first(0), 1, 1, { confirmed: true })).statusCode).toBe(200);
    expect((await income()).totalUzs).toBe(1_300_001);
    expect((await req("GET", "/admin/offline-payments/income?month=2026-13")).statusCode).toBe(400);
  });
});
