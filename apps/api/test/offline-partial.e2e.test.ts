import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { addDays, currentMonth, defaultPeriodEnd, monthOfYmd, tashkentToday, type OfflineLedger } from "@onatili/shared";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { dateCol } from "../src/billing/offline-period";
import { OWNER, createApp, login, parentTgId } from "./helpers";

const prisma = new PrismaClient();
const TG = { owner: 900002601, student: 900002602, assistant: 900002603 };
const TAG = "E2E-qisman";
const FEE = 500_000;
const today = tashkentToday();
const start = addDays(today, -10);
const end = defaultPeriodEnd(start);
const month = monthOfYmd(start);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 1)]);

async function cleanup() {
  const users = await prisma.user.findMany({ where: { telegramId: { in: [...Object.values(TG).map(BigInt), parentTgId(TG.student)] } }, select: { id: true } });
  await prisma.payment.deleteMany({ where: { userId: { in: users.map((u) => u.id) } } });
  await prisma.user.deleteMany({ where: { id: { in: users.map((u) => u.id) } } });
  await prisma.group.deleteMany({ where: { name: { startsWith: TAG } } });
}

/** «Qisman»: oyning bir qismi to'langan, qolgani keyin yoziladi. Son hamma joyda bir xil */
describe("qisman to'lov (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  let S: Record<string, string>;
  let groupId = "";
  let studentId = "";
  let n = 0;
  const req = (method: "GET" | "POST" | "PUT" | "DELETE", url: string, payload?: object, headers = H) =>
    app.inject({ method, url: `/api${url}`, headers, payload });
  const pay = (amountUzs: number, over: object = {}) =>
    req("PUT", "/admin/offline-payments", { studentId, periodStart: start, periodEnd: end, paidOn: start, amountUzs, note: "Naqd", ...over });
  const rest = (amountUzs: number, over: object = {}) =>
    req("POST", "/admin/offline-payments/rest", { studentId, month, amountUzs, paidOn: today, note: "Kartaga", key: `qolgani-${++n}-${Date.now()}`, ...over });
  const kind = (k: string) => req("POST", "/admin/offline-payments/rest-kind", { studentId, month, kind: k });
  const ledger = async (): Promise<OfflineLedger> => (await req("GET", `/admin/offline-payments?groupId=${groupId}&month=${currentMonth()}`)).json();
  const row = async () => (await ledger()).rows.find((r) => r.studentId === studentId);
  const income = async () => (await req("GET", `/admin/offline-payments/income?month=${month}&groupId=${groupId}`)).json().totalUzs as number;
  const remind = () => req("POST", "/admin/offline-payments/remind", { groupId, studentIds: [studentId] });
  /** Eski kod yozgan qator: narxi va «rest»i yo'q */
  const oldRow = (amountUzs: number, note: string) =>
    prisma.offlinePayment.create({
      data: { studentId, groupId, month, amountUzs, note, periodStart: dateCol(start), periodEnd: dateCol(end), paidOn: dateCol(start) },
    });
  /** Bitta qoldiq to'rt joyda: o'quvchi ilovasi, o'quvchi kartasi, Tahlil va To'lovlar */
  async function everywhere() {
    const mine = (await req("GET", "/billing", undefined, S)).json().offline;
    const card = (await req("GET", `/admin/students/${studentId}`)).json().billing.debt;
    const d = (await req("GET", `/admin/stats/payments?month=${currentMonth()}`)).json();
    const r = await row();
    return {
      app: mine.payment.restUzs,
      card: card?.amountUzs ?? 0,
      insights: d.partials.find((x: { studentId: string }) => x.studentId === studentId)?.amountUzs ?? 0,
      ledger: r?.partials.reduce((t, x) => t + (x.confirmed ? x.restUzs : 0), 0),
      group: d.offline.groups.find((g: { groupId: string }) => g.groupId === groupId).debtUzs ?? null,
    };
  }

  beforeAll(async () => {
    await cleanup();
    app = await createApp();
    H = (await login(app, TG.owner, "Ega", OWNER)).headers;
    S = (await login(app, TG.student, "Qismanchi", undefined, { paid: false })).headers;
    groupId = (await prisma.group.create({ data: { name: `${TAG} guruh`, monthlyFeeUzs: FEE } })).id;
    studentId = (await prisma.studentProfile.findFirstOrThrow({ where: { user: { telegramId: BigInt(TG.student) } } })).id;
  });
  beforeEach(async () => {
    await prisma.offlinePayment.deleteMany({ where: { studentId } });
    await prisma.paymentFollowUp.deleteMany({ where: { studentId } });
    await prisma.auditLog.deleteMany({ where: { action: "offline.remind" } });
    await prisma.studentProfile.update({ where: { id: studentId }, data: { groupId, mode: "OFFLINE", startedOn: dateCol(start), feeUzs: null } });
  });
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
    await app?.close();
  });

  it("300 000 berdi: «Qisman»da, yana 200 000 qoldi, qarzdor emas; hamma joyda bir xil son", async () => {
    expect((await pay(300_000)).statusCode).toBe(200);
    expect((await ledger()).totals).toMatchObject({ paid: 0, partial: 1, debtors: 0 });
    expect(await row()).toMatchObject({ state: "PAID", partials: [{ month, paidUzs: 300_000, paidOn: start, restUzs: 200_000, confirmed: true }] });
    const all = await everywhere();
    expect(all).toMatchObject({ app: 200_000, card: 200_000, insights: 200_000, ledger: 200_000 });
    const stats = (await req("GET", "/admin/stats")).json();
    expect(stats.income.partials).toEqual({ students: expect.any(Number), restUzs: expect.any(Number) });
    expect(stats.income.partials.restUzs).toBeGreaterThanOrEqual(200_000);
  });

  it("qolgani yozilgach oy to'liq: tushumga har bir pul o'z summasida bir marta kiradi", async () => {
    await pay(300_000);
    expect(await income()).toBe(300_000);
    expect((await rest(150_000)).statusCode).toBe(200);
    expect(await row()).toMatchObject({
      partials: [{ paidUzs: 450_000, restUzs: 50_000, money: [{ amountUzs: 300_000 }, { amountUzs: 150_000, paidOn: today }] }],
    });
    expect((await rest(50_000)).statusCode).toBe(200);
    expect(await income()).toBe(500_000);
    const r = await row();
    expect(r).toMatchObject({ partials: [], paid: { amountUzs: 500_000 } });
    expect(r?.paid?.parts.map((x) => x.amountUzs)).toEqual([300_000, 150_000, 50_000]);
    expect((await ledger()).totals).toMatchObject({ paid: 1, partial: 0 });
    // To'liq to'langan oyga yana yozib bo'lmaydi
    expect((await rest(10_000)).statusCode).toBe(409);
  });

  it("tugma ikki marta bosilsa ham pul bir marta yoziladi", async () => {
    await pay(300_000);
    const key = `bir-xil-kalit-${Date.now()}`;
    const codes = (await Promise.all([rest(100_000, { key }), rest(100_000, { key }), rest(100_000, { key })])).map((r) => r.statusCode);
    expect(codes).toEqual([200, 200, 200]);
    expect(await income()).toBe(400_000);
    // Ikki xodim bir vaqtda, har biri o'z oynasidan: ikkalasi ham haqiqiy pul, biri yo'qolmaydi
    await Promise.all([rest(30_000), rest(20_000)]);
    expect(await income()).toBe(450_000);
  });

  it("chegirma: qarz yozilmaydi; o'z narxi bor o'quvchi to'liq to'lagan hisoblanadi", async () => {
    await pay(300_000, { note: "Chegirma, ukasi" });
    expect((await ledger()).totals).toMatchObject({ paid: 1, partial: 0 });
    expect(await everywhere()).toMatchObject({ app: 0, card: 0, insights: 0, ledger: 0 });
    await prisma.offlinePayment.deleteMany({ where: { studentId } });
    await prisma.studentProfile.update({ where: { id: studentId }, data: { feeUzs: 300_000 } });
    await pay(300_000);
    expect((await ledger()).totals).toMatchObject({ paid: 1, partial: 0 });
  });

  it("eski yozuv: «Qisman»da ko'rinadi, lekin qarz emas va eslatma bormaydi; ustoz tasdiqlagach boradi", async () => {
    await oldRow(300_000, "Naqd");
    expect((await ledger()).totals).toMatchObject({ partial: 1, debtors: 0 });
    expect(await row()).toMatchObject({ partials: [{ restUzs: 200_000, confirmed: false }] });
    expect(await everywhere()).toMatchObject({ app: 0, card: 0, insights: 0, ledger: 0 });
    expect((await remind()).statusCode).toBe(409);
    expect(await prisma.paymentFollowUp.count({ where: { studentId, kind: "BOT" } })).toBe(0);

    expect((await kind("WAIT")).statusCode).toBe(200);
    expect(await everywhere()).toMatchObject({ app: 200_000, card: 200_000, insights: 200_000, ledger: 200_000 });
    expect((await remind()).json()).toMatchObject({ students: 1 });
  });

  it("«Chegirma edi» bir bosishda yopadi va qaytarilsa yana aytilmagan holatga o'tadi", async () => {
    await oldRow(300_000, "Naqd");
    await kind("DISCOUNT");
    expect((await ledger()).totals).toMatchObject({ paid: 1, partial: 0 });
    await kind("ASK");
    expect(await row()).toMatchObject({ partials: [{ restUzs: 200_000, confirmed: false }] });
    expect((await remind()).statusCode).toBe(409);
  });

  it("eski «Chegirma» izohli yozuv «Toʻlagan»da qoladi", async () => {
    await oldRow(300_000, "Chegirma");
    expect((await ledger()).totals).toMatchObject({ paid: 1, partial: 0 });
  });

  it("qaytarish: avval oxirgi pul, keyin butun yozuv", async () => {
    await pay(300_000);
    await rest(200_000);
    const undo = () => req("DELETE", `/admin/offline-payments/${studentId}/${month}`);
    expect((await undo()).statusCode).toBe(200);
    expect(await row()).toMatchObject({ paid: { amountUzs: 300_000, paidOn: start }, partials: [{ restUzs: 200_000, confirmed: true }] });
    expect(await income()).toBe(300_000);
    expect((await undo()).statusCode).toBe(200);
    expect(await income()).toBe(0);
    expect((await row())?.state).toBe("DEBTOR");
  });

  it("bo'lib to'langan oy «Toʻladi» bilan ustidan yozilmaydi", async () => {
    await pay(300_000);
    await rest(100_000);
    expect((await pay(500_000)).statusCode).toBe(409);
    expect(await income()).toBe(400_000);
  });

  it("korzinkadan tiklansa pullar soni va summasi joyiga qaytadi", async () => {
    await pay(300_000);
    await rest(200_000);
    const sp = await prisma.studentProfile.findUniqueOrThrow({ where: { id: studentId }, include: { user: true } });
    expect((await req("DELETE", `/admin/students/${studentId}?force=1`)).statusCode).toBe(200);
    expect(await prisma.offlinePaymentPart.count({ where: { payment: { studentId } } })).toBe(0);
    const item = (await req("GET", "/admin/trash")).json().find((x: { title: string }) => x.title.startsWith(sp.user.firstName));
    expect((await req("POST", `/admin/trash/${item.id}/restore`)).statusCode).toBe(200);
    const p = await prisma.offlinePayment.findFirstOrThrow({ where: { studentId }, include: { parts: true } });
    expect(p.amountUzs).toBe(500_000);
    expect(p.parts.map((x) => x.amountUzs).sort()).toEqual([200_000, 300_000]);
  });

  it("ilovadagi chek: qolgan summa so'raladi, tasdiqlansa shu oyga yoziladi, bekor qilinsa faqat u olinadi", async () => {
    await pay(300_000);
    const sent = await app.inject({
      method: "POST",
      url: "/api/billing/payments?group=1",
      headers: { ...S, "content-type": "image/jpeg" },
      payload: JPEG,
    });
    expect(sent.statusCode).toBe(201);
    const receipt = await prisma.payment.findFirstOrThrow({ where: { user: { telegramId: BigInt(TG.student) }, status: "PENDING" } });
    expect(receipt.amountUzs).toBe(200_000);
    const codes = (await Promise.all([1, 2].map(() => req("POST", `/admin/payments/${receipt.id}/approve`)))).map((r) => r.statusCode);
    expect(codes.sort()).toEqual([200, 409]);
    expect(await income()).toBe(500_000);
    expect(await prisma.offlinePayment.count({ where: { studentId } })).toBe(1);
    expect((await req("POST", `/admin/payments/${receipt.id}/revoke`, { reason: "Xato" })).statusCode).toBe(200);
    expect(await row()).toMatchObject({ partials: [{ paidUzs: 300_000, restUzs: 200_000 }] });
  });

  it("noto'g'ri so'rovlar: kelajak sanasi, juda kichik summa, topilmagan oy", async () => {
    await pay(300_000);
    expect((await rest(100_000, { paidOn: addDays(today, 1) })).statusCode).toBe(400);
    expect((await rest(500)).statusCode).toBe(400);
    expect((await rest(100_000, { month: "2020-01" })).statusCode).toBe(404);
    expect((await req("POST", "/admin/offline-payments/rest", { studentId, month, amountUzs: 100_000, note: null, key: "oquvchi-kaliti" }, S)).statusCode).toBe(
      403,
    );
  });
});
