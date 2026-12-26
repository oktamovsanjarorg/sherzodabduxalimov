import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { addDays, addMonths, currentMonth, defaultPeriodEnd, periodEndFor, tashkentToday } from "@onatili/shared";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { dateCol } from "../src/billing/offline-period";
import { OWNER, createApp, login, parentTgId } from "./helpers";

const prisma = new PrismaClient();
const TG = { owner: 900001501, student: 900001502 };
const TAG = "E2E-pulyoli";
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 1)]);
const FEE = 500_000;
const today = tashkentToday();
const month = currentMonth();

async function cleanup() {
  const ids = Object.values(TG);
  const users = await prisma.user.findMany({ where: { telegramId: { in: [...ids.map(BigInt), ...ids.map(parentTgId)] } }, select: { id: true } });
  await prisma.payment.deleteMany({ where: { userId: { in: users.map((u) => u.id) } } });
  await prisma.user.deleteMany({ where: { id: { in: users.map((u) => u.id) } } });
  await prisma.group.deleteMany({ where: { name: { startsWith: TAG } } });
}

/** Prod'da ko'rilgan (yoki kodda isbotlangan) holatlar: to'lov yo'qolmasin, ikki marta sanalmasin, o'z oyida tursin */
describe("pul yo'li: to'lov yo'qolmaydi va o'z oyida turadi (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  let S: Record<string, string>;
  let groupId = "";
  let id = "";
  let userId = "";
  const req = (method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", url: string, payload?: object, headers = H) =>
    app.inject({ method, url: `/api${url}`, headers, payload });
  const rows = async () =>
    (await prisma.offlinePayment.findMany({ where: { studentId: id }, orderBy: { periodStart: "asc" } })).map((p) => ({
      month: p.month,
      start: p.periodStart?.toISOString().slice(0, 10),
      end: p.periodEnd?.toISOString().slice(0, 10),
      amountUzs: p.amountUzs,
    }));
  const next = async () => (await req("GET", `/admin/offline-payments/student/${id}`)).json();
  const pay = (start: string, months = 1, amountUzs = FEE * months) =>
    req("PUT", "/admin/offline-payments", {
      studentId: id,
      periodStart: start,
      periodEnd: periodEndFor(start, months),
      paidOn: today,
      amountUzs,
      note: "Naqd",
    });
  const sendReceipt = async () => {
    const r = await app.inject({ method: "POST", url: "/api/billing/payments?group=1", headers: { ...S, "content-type": "image/jpeg" }, payload: JPEG });
    expect(r.statusCode).toBe(201);
    return r.json().id as string;
  };

  beforeAll(async () => {
    await cleanup();
    app = await createApp();
    H = (await login(app, TG.owner, "Ega", OWNER)).headers;
    const s = await login(app, TG.student, "Oldindan", undefined, { paid: false });
    S = s.headers;
    userId = s.userId;
    groupId = (await req("POST", "/admin/groups", { name: `${TAG} guruh` })).json().id;
    await req("PATCH", `/admin/offline-payments/groups/${groupId}/fee`, { monthlyFeeUzs: FEE });
    id = (await prisma.studentProfile.findFirstOrThrow({ where: { userId } })).id;
    await req("POST", `/admin/groups/${groupId}/students`, { studentIds: [id] });
  });
  beforeEach(async () => {
    await prisma.offlinePayment.deleteMany({ where: { studentId: id } });
    await prisma.payment.deleteMany({ where: { userId } });
  });
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
    await app?.close();
  });

  it("ketma-ket uch chek: har biri o'z oyiga yoziladi, avvalgisi ustidan yozilmaydi", async () => {
    for (let i = 0; i < 3; i++) expect((await req("POST", `/admin/payments/${await sendReceipt()}/approve`)).statusCode).toBe(200);
    const got = await rows();
    expect(got).toHaveLength(3);
    expect(got.reduce((t, r) => t + r.amountUzs, 0)).toBe(3 * FEE);
    expect(got.map((r) => r.start)).toEqual([today, addDays(got[0]!.end!, 1), addDays(got[1]!.end!, 1)]);
  });

  it("to'lov oynasi oldindan to'langan oyni taklif qilmaydi: navbatdagi bo'sh oy va «gacha to'lagan» oxirgi sana", async () => {
    await pay(today);
    const second = addDays(defaultPeriodEnd(today), 1);
    await pay(second);
    expect(await next()).toMatchObject({ coveredUntil: defaultPeriodEnd(second), nextPeriodStart: addDays(defaultPeriodEnd(second), 1) });
  });

  it("oldindan to'laganga «to'lang» deb eslatilmaydi, guruh ro'yxatida ham oxirgi sana", async () => {
    // Joriy davr 2 kundan keyin tugaydi, keyingi oy ham to'langan
    const end = addDays(today, 2);
    const start = addDays(addMonths(addDays(end, 1), -1), 0);
    await prisma.offlinePayment.createMany({
      data: [
        { month: start.slice(0, 7), start, end },
        { month: addDays(end, 1).slice(0, 7), start: addDays(end, 1), end: defaultPeriodEnd(addDays(end, 1)) },
      ].map((p) => ({ studentId: id, groupId, amountUzs: FEE, month: p.month, periodStart: dateCol(p.start), periodEnd: dateCol(p.end) })),
      skipDuplicates: true,
    });
    const until = defaultPeriodEnd(addDays(end, 1));
    const { payment } = (await req("GET", "/me/today", undefined, S)).json();
    expect(payment).toMatchObject({ state: "PAID", level: "none", coveredUntil: until });
    const row = (await req("GET", `/admin/offline-payments?groupId=${groupId}&month=${month}`)).json().rows[0];
    expect(row).toMatchObject({ state: "PAID", coveredUntil: until, inGroup: true });
  });

  it("chek bor to'lov ustidan yozmaydi: xato qaytadi va chek kutayotganicha qoladi", async () => {
    const receipt = await sendReceipt();
    // Bo'shliqdan keyingi to'lov (yanvarga yozib yuborilgan) chek davri bilan kesishadi
    const later = addDays(today, 10);
    expect((await pay(later)).statusCode).toBe(200);
    expect((await req("POST", `/admin/payments/${receipt}/approve`)).statusCode).toBe(409);
    expect(await rows()).toEqual([expect.objectContaining({ start: later, amountUzs: FEE })]);
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: receipt } })).status).toBe("PENDING");
  });

  it("chek ertasiga tasdiqlansa ham pul chek yuborilgan kuni olingan bo'lib yoziladi", async () => {
    const receipt = await sendReceipt();
    const sent = addDays(today, -4);
    await prisma.payment.update({ where: { id: receipt }, data: { createdAt: new Date(`${sent}T10:00:00+05:00`) } });
    expect((await req("POST", `/admin/payments/${receipt}/approve`)).statusCode).toBe(200);
    expect((await prisma.offlinePayment.findFirstOrThrow({ where: { studentId: id } })).paidOn?.toISOString().slice(0, 10)).toBe(sent);
  });

  it("3 oylik to'lov har oyga alohida yoziladi; ikki marta bosilsa takrorlanmaydi; endigina bosilgani butunlay qaytadi", async () => {
    const [a, b] = await Promise.all([pay(today, 3, 1_400_000), pay(today, 3, 1_400_000)]);
    expect([a.statusCode, b.statusCode]).toEqual([200, 200]);
    expect((await pay(today, 3, 1_400_000)).statusCode).toBe(200);
    const got = await rows();
    // Uch oyga 100 000 yetmadi: avval birinchi oylar to'ladi, qolgani oxirgi oyda «Qisman»
    expect(got.map((r) => r.amountUzs)).toEqual([500_000, 500_000, 400_000]);
    expect(got.map((r) => r.start)).toEqual([0, 1, 2].map((i) => addMonths(today, i)));
    expect(got[2]!.end).toBe(periodEndFor(today, 3));
    // Bitta oy qaytarilsa faqat o'sha oy, «Bekor qilish» (whole) esa butun to'lov
    expect((await req("DELETE", `/admin/offline-payments/${id}/${got[2]!.month}`)).statusCode).toBe(200);
    expect(await rows()).toHaveLength(2);
    expect((await req("DELETE", `/admin/offline-payments/${id}/${got[0]!.month}?whole=1`)).statusCode).toBe(200);
    expect(await rows()).toEqual([]);
  });

  it("ko'p oylik to'lov alohida to'langan oyni ustidan yozmaydi", async () => {
    const second = addMonths(today, 1);
    expect((await pay(second, 1, 450_000)).statusCode).toBe(200);
    expect((await pay(today, 2)).statusCode).toBe(409);
    expect(await rows()).toEqual([expect.objectContaining({ start: second, amountUzs: 450_000 })]);
    // Avval bir oyga belgilangan to'lov keyin ikki oyga uzaytirilsa, yangisi qo'shiladi
    await prisma.offlinePayment.deleteMany({ where: { studentId: id } });
    await pay(today);
    expect((await pay(today, 2)).statusCode).toBe(200);
    expect((await rows()).map((r) => r.amountUzs)).toEqual([FEE, FEE]);
  });

  it("cheki tekshirilayotgan qarzdorga eslatma bormaydi, tahlilda «chek kutilmoqda»; nomi «Oylik toʻlov»", async () => {
    await prisma.studentProfile.update({ where: { id }, data: { startedOn: dateCol(addDays(today, -20)) } });
    await sendReceipt();
    expect((await req("POST", "/admin/offline-payments/remind", { groupId })).statusCode).toBe(409);
    const d = (await req("GET", `/admin/stats/payments?month=${month}`)).json();
    expect(d.debtors.find((x: { studentId: string }) => x.studentId === id)).toMatchObject({ kind: "OFFLINE", pendingReceipt: true });
    expect((await req("GET", `/admin/students/${id}`)).json().billing.payments[0]).toMatchObject({ title: "Oylik toʻlov", amountUzs: FEE });
    await prisma.payment.deleteMany({ where: { userId } });
    expect((await req("POST", "/admin/offline-payments/remind", { groupId })).statusCode).toBe(200);
  });

  it("guruh almashtirgan o'quvchi: oldingi guruhida to'lovi qoladi, lekin belgi bilan", async () => {
    await pay(today);
    const g2 = (await req("POST", "/admin/groups", { name: `${TAG} 2-guruh` })).json().id;
    await req("POST", `/admin/groups/${g2}/students`, { studentIds: [id] });
    const inGroup = async (g: string) =>
      (await req("GET", `/admin/offline-payments?groupId=${g}&month=${month}`)).json().rows.map((r: { inGroup: boolean }) => r.inGroup);
    expect(await inGroup(groupId)).toEqual([false]);
    expect(await inGroup(g2)).toEqual([true]);
  });
});
