import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { defaultPeriodEnd, tashkentToday } from "@onatili/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { OWNER, createApp, login, parentTgId } from "./helpers";

const prisma = new PrismaClient();
const TG = { owner: 900001201, student: 900001202, outsider: 900001203 };
const TAG = "E2E-grouprcpt";
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 1)]);

async function cleanup() {
  const users = await prisma.user.findMany({
    where: { telegramId: { in: [...Object.values(TG).map(BigInt), ...Object.values(TG).map(parentTgId)] } },
    select: { id: true },
  });
  await prisma.payment.deleteMany({ where: { userId: { in: users.map((u) => u.id) } } });
  await prisma.user.deleteMany({ where: { id: { in: users.map((u) => u.id) } } });
  await prisma.group.deleteMany({ where: { name: { startsWith: TAG } } });
}

describe("F-02 guruh o'quvchisi chek yuboradi, xodim tasdiqlaydi; T-11 ikki marta bosish (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  let S: Record<string, string>;
  let O: Record<string, string>;
  let profileId = "";
  const req = (method: "GET" | "POST" | "PUT" | "DELETE" | "PATCH", url: string, payload?: object, headers = H) =>
    app.inject({ method, url: `/api${url}`, headers, payload });
  const send = (headers = S) =>
    app.inject({ method: "POST", url: "/api/billing/payments?group=1", headers: { ...headers, "content-type": "image/jpeg" }, payload: JPEG });

  beforeAll(async () => {
    await cleanup();
    app = await createApp();
    H = (await login(app, TG.owner, "Ega", OWNER)).headers;
    S = (await login(app, TG.student, "Guruhchi", undefined, { paid: false })).headers;
    O = (await login(app, TG.outsider, "Tashqarida", undefined, { paid: false })).headers;
    const groupId = (await req("POST", "/admin/groups", { name: `${TAG} guruh` })).json().id;
    await req("PATCH", `/admin/offline-payments/groups/${groupId}/fee`, { monthlyFeeUzs: 300000 });
    profileId = (await prisma.studentProfile.findFirstOrThrow({ where: { user: { telegramId: BigInt(TG.student) } } })).id;
    await req("POST", `/admin/groups/${groupId}/students`, { studentIds: [profileId] });
  });
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
    await app?.close();
  });

  it("guruhda bo'lmagan o'quvchi guruh chekini yubora olmaydi", async () => {
    expect((await send(O)).statusCode).toBe(409);
  });

  it("bir vaqtda ikki marta yuborsa bitta chek yaratiladi; ilovada 'tekshirilmoqda' ko'rinadi", async () => {
    const [a, b] = await Promise.all([send(), send()]);
    expect([a.statusCode, b.statusCode].sort()).toEqual([201, 409]);
    const view = (await req("GET", "/billing", undefined, S)).json();
    expect(view.offline.pending).toMatchObject({ amountUzs: 300000, status: "PENDING" });
    const list = (await req("GET", "/admin/payments?status=PENDING")).json();
    expect(list.find((p: { student: { name: string } }) => p.student.name.startsWith("Guruhchi"))).toMatchObject({ isGroupFee: true, amountUzs: 300000 });
  });

  it("tasdiqlansa to'lov belgilanadi; ikkinchi tasdiq 409 va bitta yozuv qoladi", async () => {
    const pay = await prisma.payment.findFirstOrThrow({ where: { user: { telegramId: BigInt(TG.student) }, status: "PENDING" } });
    const [a, b] = await Promise.all([req("POST", `/admin/payments/${pay.id}/approve`), req("POST", `/admin/payments/${pay.id}/approve`)]);
    expect([a.statusCode, b.statusCode].sort()).toEqual([200, 409]);
    const rows = await prisma.offlinePayment.findMany({ where: { studentId: profileId } });
    expect(rows).toHaveLength(1);
    expect(rows[0].amountUzs).toBe(300000);
    const view = (await req("GET", "/billing", undefined, S)).json();
    expect(view.offline).toMatchObject({ pending: null, rejected: null });
    // «Toʻlov» sahifasi: qachongacha toʻlangani va davr sanalari (qaysi kundan qaysi kungacha)
    const today = tashkentToday();
    const end = defaultPeriodEnd(today);
    expect(view.offline.payment).toMatchObject({ state: "PAID", feeUzs: 300000, coveredUntil: end, overdueDays: null });
    expect(view.offline.history).toEqual([{ start: today, end, amountUzs: 300000, paidOn: today }]);
  });

  it("tasdiqlangan chek bekor qilinsa, 'to'ladi' belgisi ham o'chadi", async () => {
    const pay = await prisma.payment.findFirstOrThrow({ where: { user: { telegramId: BigInt(TG.student) }, status: "APPROVED" } });
    expect((await req("POST", `/admin/payments/${pay.id}/revoke`, { reason: "Xato tasdiqlangan" })).statusCode).toBe(200);
    expect(await prisma.offlinePayment.count({ where: { studentId: profileId } })).toBe(0);
    const { offline } = (await req("GET", "/billing", undefined, S)).json();
    expect(offline).toMatchObject({ history: [], rejected: { status: "REJECTED", isGroupFee: true, reviewNote: "Bekor qilindi: Xato tasdiqlangan" } });
  });

  it("yangi chek yuborilsa rad etilgani ko'rinmaydi; u ham rad etilsa sababi yangilanadi", async () => {
    expect((await send()).statusCode).toBe(201);
    let { offline } = (await req("GET", "/billing", undefined, S)).json();
    expect(offline).toMatchObject({ pending: { status: "PENDING" }, rejected: null });
    expect((await req("POST", `/admin/payments/${offline.pending.id}/reject`, { reason: "Summa koʻrinmayapti" })).statusCode).toBe(200);
    ({ offline } = (await req("GET", "/billing", undefined, S)).json());
    expect(offline).toMatchObject({ pending: null, rejected: { reviewNote: "Summa koʻrinmayapti" } });
  });

  it("T-11: xodim 'To'ladi'ni ikki marta bossa ham bitta yozuv, ikkinchi so'rov xato bermaydi", async () => {
    const body = { studentId: profileId, periodStart: "2026-12-01", periodEnd: "2026-12-31", paidOn: "2026-12-05", amountUzs: 300000, note: "Naqd" };
    const [a, b] = await Promise.all([req("PUT", "/admin/offline-payments", body), req("PUT", "/admin/offline-payments", body)]);
    expect([a.statusCode, b.statusCode]).toEqual([200, 200]);
    expect(await prisma.offlinePayment.count({ where: { studentId: profileId } })).toBe(1);
    // Naqd toʻladi: avvalgi rad etilgan chek endi eslatilmaydi
    const { offline } = (await req("GET", "/billing", undefined, S)).json();
    expect(offline.rejected).toBeNull();
    expect(offline.history).toEqual([{ start: "2026-12-01", end: "2026-12-31", amountUzs: 300000, paidOn: "2026-12-05" }]);
  });
});
