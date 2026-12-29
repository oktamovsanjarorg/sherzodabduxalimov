import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { dateCol } from "../src/billing/offline-period";
import { NotifyService } from "../src/notify/notify.service";
import { OWNER, createApp, login, parentTgId } from "./helpers";

const prisma = new PrismaClient();
const TAG = "E2E-pulxavf";
const FEE = 500_000;
const TG = { owner: 900001560, a: 900001561, helper: 900001562 };
const all = [...Object.values(TG).map(BigInt), ...Object.values(TG).map(parentTgId)];
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 1)]);
/** Faqat soat suriladi: yil almashishi va tasdiqlash kechikishi sinaladi */
const clock = (iso: string) => {
  vi.useRealTimers();
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${iso}+05:00`) });
};
const money = { offlinePayments: { deleteMany: {} } };

async function cleanup() {
  await prisma.payment.deleteMany({ where: { user: { telegramId: { in: all } } } });
  await prisma.subscription.deleteMany({ where: { user: { telegramId: { in: all } } } });
  await prisma.plan.deleteMany({ where: { name: { startsWith: TAG } } });
  await prisma.trashItem.deleteMany({ where: { title: { contains: "Pulxavf" } } });
  await prisma.expense.deleteMany({ where: { note: TAG } });
  await prisma.user.deleteMany({ where: { telegramId: { in: all } } });
  await prisma.group.deleteMany({ where: { name: { startsWith: TAG } } });
}

describe("pul ikki marta yozilmaydi va yo'qolmaydi (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  let A: Record<string, string>;
  let groupId = "";
  let id = "";
  let userId = "";
  const req = (method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", url: string, payload?: object, headers = H) =>
    app.inject({ method, url: `/api${url}`, headers, payload });
  const at = async (iso: string) => {
    clock(iso);
    H = (await login(app, TG.owner, "Ega", OWNER)).headers;
    A = (await login(app, TG.a, "Pulxavf", undefined, { paid: false })).headers;
  };
  const pay = (periodStart: string, amountUzs = FEE, note = "Naqd") => req("PUT", "/admin/offline-payments", { studentId: id, periodStart, amountUzs, note });
  const receipt = async () => {
    const headers = { ...A, "content-type": "image/jpeg" };
    const r = (await app.inject({ method: "POST", url: "/api/billing/payments?group=1", headers, payload: JPEG })).json();
    // Baza vaqti haqiqiy, sinovdagi soat esa surilgan: chek ham shu soat bilan yuborilgan bo'lsin
    return prisma.payment.update({ where: { id: r.id }, data: { createdAt: new Date() } });
  };
  const approve = async (r: { id: string }) => (await req("POST", `/admin/payments/${r.id}/approve`)).statusCode;
  const rows = async () => (await prisma.offlinePayment.findMany({ where: { studentId: id }, orderBy: { month: "asc" } })).map((p) => [p.month, p.amountUzs]);
  const startOn = (day: string) => prisma.studentProfile.update({ where: { id }, data: { startedOn: dateCol(day) } });
  const remind = () => req("POST", "/admin/offline-payments/remind", { groupId });

  beforeAll(async () => {
    await cleanup();
    app = await createApp();
    H = (await login(app, TG.owner, "Ega", OWNER)).headers;
    userId = (await login(app, TG.a, "Pulxavf", undefined, { paid: false })).userId;
    id = (await prisma.studentProfile.findUniqueOrThrow({ where: { userId } })).id;
    groupId = (await prisma.group.create({ data: { name: `${TAG} guruh`, monthlyFeeUzs: FEE } })).id;
  });
  beforeEach(async () => {
    vi.useRealTimers();
    await prisma.payment.deleteMany({ where: { userId } });
    await prisma.auditLog.deleteMany({ where: { action: "offline.remind", entityId: { startsWith: groupId } } });
    await prisma.studentProfile.update({ where: { id }, data: { ...money, groupId, startedOn: null, finishedAt: null, finishedGroupId: null } });
    await at("2026-12-29T12:00:00");
  });
  afterAll(async () => {
    vi.useRealTimers();
    await cleanup();
    await prisma.$disconnect();
    await app?.close();
  });

  it("ilova cheki: shu orada qo'lda yozilgan pul keyingi oyga ikkinchi marta yozilmaydi", async () => {
    await startOn("2026-12-10");
    const full = await receipt();
    await pay("2026-12-10");
    expect(await approve(full)).toBe(409);
    expect(await rows()).toEqual([["2026-12", FEE]]);
    // Qo'lda yozilgani olib tashlansa, chek o'z oyiga tushadi
    await req("DELETE", `/admin/offline-payments/${id}/2026-12`);
    expect(await approve(full)).toBe(200);
    expect(await rows()).toEqual([["2026-12", FEE]]);
  });

  it("qolgan pul uchun chek: qolgani qo'lda yozilgan yoki chegirma qilingan bo'lsa yozilmaydi", async () => {
    for (const close of [
      { url: "/admin/offline-payments/rest", body: { studentId: id, month: "2026-12", amountUzs: 200_000, note: "Kartaga", key: "pulxavf-01" } },
      { url: "/admin/offline-payments/rest-kind", body: { studentId: id, month: "2026-12", kind: "DISCOUNT" } },
    ]) {
      await prisma.payment.deleteMany({ where: { userId } });
      await prisma.offlinePayment.deleteMany({ where: { studentId: id } });
      await pay("2026-12-10", 300_000);
      const rest = await receipt();
      expect(rest.amountUzs).toBe(200_000);
      expect((await req("POST", close.url, close.body)).statusCode).toBeLessThan(300);
      expect(await approve(rest)).toBe(409);
      expect(await rows()).toHaveLength(1);
    }
  });

  it("kech tasdiqlangan chek va oldindan to'langan oy: odatdagidek yoziladi", async () => {
    await pay("2026-12-10");
    const next = await receipt();
    await at("2027-01-12T12:00:00");
    expect(await approve(next)).toBe(200);
    expect(await rows()).toEqual([
      ["2026-12", FEE],
      ["2027-01", FEE],
    ]);
  });

  it("chek puli Korzinkadan tiklangan bo'lsa, qayta tasdiqlash uni ikkinchi marta yozmaydi", async () => {
    await startOn("2026-12-10");
    const r = await receipt();
    expect(await approve(r)).toBe(200);
    expect((await req("POST", `/admin/payments/${r.id}/undo`)).statusCode).toBeLessThan(300);
    const t = await prisma.trashItem.findFirstOrThrow({ where: { kind: "OFFLINE_PAYMENT", title: { contains: "Pulxavf" } }, orderBy: { createdAt: "desc" } });
    expect((await req("POST", `/admin/trash/${t.id}/restore`)).statusCode).toBeLessThan(300);
    expect(await approve(r)).toBe(200);
    expect(await rows()).toEqual([["2026-12", FEE]]);
  });

  it("eski chek bekor qilinsa, o'sha oyga keyin yozilgan naqd pul qoladi", async () => {
    await startOn("2026-12-10");
    const r = await receipt();
    await approve(r);
    await req("DELETE", `/admin/offline-payments/${id}/2026-12`);
    await pay("2026-12-10");
    expect((await req("POST", `/admin/payments/${r.id}/revoke`, { reason: "Pul tushmagan" })).statusCode).toBeLessThan(300);
    expect(await rows()).toEqual([["2026-12", FEE]]);
  });

  it("chekdan yozilgan summa eski ochiq oynadan boshqa summaga almashmaydi", async () => {
    await startOn("2026-12-10");
    await approve(await receipt());
    expect((await pay("2026-12-10", 300_000)).statusCode).toBe(409);
    expect((await pay("2026-12-10", FEE, "Izoh")).statusCode).toBe(200);
    const p = await prisma.offlinePayment.findFirstOrThrow({ where: { studentId: id } });
    expect(p).toMatchObject({ amountUzs: FEE, note: "Izoh", receiptKey: expect.stringContaining("payment:") as string });
  });

  it("eslatma: to'lanmagan oyning nomi yoziladi; parallel bosilsa va oy almashsa ham bir marta ketadi", async () => {
    await startOn("2026-12-20");
    await at("2027-01-02T12:00:00");
    const send = vi.spyOn(app.get(NotifyService), "send");
    const codes = (await Promise.all([remind(), remind(), remind()])).map((r) => r.statusCode).sort();
    expect(codes.filter((c) => c < 300)).toHaveLength(1);
    expect(send.mock.calls).toHaveLength(2); // ota-ona va o'quvchi
    for (const [, text] of send.mock.calls) {
      expect(text).toContain("ekabr 2026 oyi uchun");
      expect(text).not.toContain("anvar");
    }
    await prisma.auditLog.updateMany({
      where: { action: "offline.remind", entityId: { startsWith: groupId } },
      data: { entityId: `${groupId}:2026-12`, createdAt: new Date("2027-01-01T20:00:00+05:00") },
    });
    expect((await remind()).statusCode).toBe(409);
    send.mockRestore();
  });

  it("arxivdan qaytgan o'quvchi: boshlagan sanasi yangilansa, o'qimagan oylari qarz emas", async () => {
    await startOn("2026-08-01");
    for (const m of ["2026-08-01", "2026-09-01"]) await pay(m);
    const debt = async () => (await req("GET", `/admin/students/${id}`)).json().billing.debt;
    expect((await debt()).amountUzs).toBeGreaterThan(FEE);
    await req("PATCH", `/admin/students/${id}`, { startedOn: "2026-12-28" });
    expect(await debt()).toBeNull();
    expect((await req("GET", `/admin/offline-payments/student/${id}`)).json()).toMatchObject({ nextPeriodStart: "2026-12-28", coveredUntil: "2026-09-30" });
  });

  it("obuna qo'lda berilganda ikki marta bosilsa, pul bir marta yoziladi", async () => {
    const plan = await prisma.plan.create({ data: { name: `${TAG} tarif`, priceUzs: 150_000, durationDays: 90 } });
    const give = () => req("POST", "/admin/subscriptions", { userId, planId: plan.id, note: "Naqd" });
    const [x, y] = await Promise.all([give(), give()]);
    expect([x.statusCode, y.statusCode].every((c) => c < 300)).toBe(true);
    expect(x.json().paymentId).toBe(y.json().paymentId);
    expect(await prisma.payment.count({ where: { userId, planId: plan.id } })).toBe(1);
  });

  it("har oylik xarajat ikki marta saqlansa, o'tgan oylar qoladi; eski bo'lagi qayta yoqilmaydi", async () => {
    const data = { category: "RENT" as const, currency: "UZS", repeats: true, note: TAG };
    const e = await prisma.expense.create({ data: { ...data, date: dateCol("2026-10-05"), amount: 1_000_000 } });
    const put = (amount: number) => req("PUT", `/admin/finance/expenses/${e.id}`, { ...data, date: "2026-12-05", amount });
    await Promise.all([put(1_500_000), put(1_500_000)]);
    expect((await put(1_600_000)).statusCode).toBe(200); // eski oynadan boshqa odam
    const list = await prisma.expense.findMany({ where: { note: TAG }, orderBy: { date: "asc" } });
    expect(list.map((x) => [x.date.toISOString().slice(0, 10), x.until?.toISOString().slice(0, 10) ?? null, x.amount])).toEqual([
      ["2026-10-05", "2026-11-30", 1_000_000],
      ["2026-12-05", null, 1_600_000],
    ]);
    expect((await req("POST", `/admin/finance/expenses/${e.id}/stop`, { resume: true })).statusCode).toBe(409);
  });

  it("to'lov huquqi yo'q yordamchi summani na kartada, na suhbatda ko'radi", async () => {
    await startOn("2026-12-10");
    await receipt();
    await login(app, TG.helper, "Yordamchi");
    await prisma.user.update({ where: { telegramId: BigInt(TG.helper) }, data: { role: "ASSISTANT", permissions: ["STUDENTS", "PARENTS"] } });
    const S = (await login(app, TG.helper, "Yordamchi")).headers;
    const saved = await req("PATCH", `/admin/students/${id}`, { lastName: "Karimov" }, S);
    expect(saved.statusCode).toBe(200);
    expect(saved.json()).toMatchObject({ name: "Pulxavf Karimov", billing: null });
    const texts = async (headers: Record<string, string>) => JSON.stringify((await req("GET", `/admin/chat/${userId}`, undefined, headers)).json().messages);
    expect(await texts(S)).not.toContain("cheki yubordi");
    expect(await texts(H)).toContain("cheki yubordi");
  });
});
