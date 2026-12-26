import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { addDays, debtSince, debtText, tashkentToday } from "@onatili/shared";
import { Queue } from "bullmq";
import { strFromU8, unzipSync } from "fflate";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { redisConnection } from "../src/media/queue";
import { NOTIFY_QUEUE, type NotifyJob } from "../src/notify/notify.service";
import { OWNER, createApp, login } from "./helpers";

const prisma = new PrismaClient();
const TG = { owner: 900007101, student: 900007102, parent: 900007103 };
const TAG = "E2E-undo";
const queue = new Queue<NotifyJob>(NOTIFY_QUEUE, { prefix: "onatili-e2e", connection: redisConnection(process.env.REDIS_URL ?? "redis://localhost:6381") });
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 1)]);

async function cleanup() {
  const ids = (await prisma.user.findMany({ where: { telegramId: { in: Object.values(TG).map(BigInt) } }, select: { id: true } })).map((u) => u.id);
  await prisma.payment.deleteMany({ where: { userId: { in: ids } } });
  await prisma.subscription.deleteMany({ where: { userId: { in: ids } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
  await prisma.plan.deleteMany({ where: { name: { startsWith: TAG } } });
  await prisma.group.deleteMany({ where: { name: { startsWith: TAG } } });
}

describe("«Yozildi · Qaytarish» va bekor qilish (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  let S: Record<string, string>;
  let userId = "";
  let profileId = "";
  let planId = "";
  let groupId = "";
  const req = (method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", url: string, payload?: object, headers = H) =>
    app.inject({ method, url: `/api${url}`, headers, payload });
  const upload = async (query: string) =>
    (await app.inject({ method: "POST", url: `/api/billing/payments?${query}`, headers: { ...S, "content-type": "image/jpeg" }, payload: JPEG })).json()
      .id as string;
  const grant = async () => (await req("POST", "/admin/subscriptions", { userId, planId, note: "Naqd" })).json() as { paymentId: string };
  const texts = async (chat: number) =>
    (await queue.getJobs(["waiting", "delayed", "prioritized"])).filter((j) => String(j.data.chatId) === String(chat)).map((j) => j.data.text);
  const card = async () => (await req("GET", `/admin/students/${profileId}`)).json().billing;
  const pay = (id: string) => prisma.payment.findUniqueOrThrow({ where: { id }, include: { subscription: true } });

  beforeAll(async () => {
    await cleanup();
    app = await createApp();
    H = (await login(app, TG.owner, "Ega", OWNER)).headers;
    S = (await login(app, TG.student, "Bekzod", undefined, { paid: false })).headers;
    const student = await prisma.user.findUniqueOrThrow({ where: { telegramId: BigInt(TG.student) }, include: { student: true } });
    userId = student.id;
    profileId = student.student!.id;
    await prisma.user.create({
      data: {
        telegramId: BigInt(TG.parent),
        firstName: "Ona",
        role: "PARENT",
        parentLinks: { create: { studentId: profileId, status: "APPROVED", relation: "Onasi" } },
      },
    });
    groupId = (await req("POST", "/admin/groups", { name: `${TAG} guruh` })).json().id;
    await req("PATCH", `/admin/offline-payments/groups/${groupId}/fee`, { monthlyFeeUzs: 500_000 });
    planId = (await req("POST", "/admin/plans", { name: `${TAG} 1 oy`, priceUzs: 200_000, durationDays: 30 })).json().id;
  });
  /** Guruh oʻquvchisi online tarif olmaydi: guruhga faqat guruh toʻlovi sinaladigan testda qoʻshiladi */
  const joinGroup = () => req("POST", `/admin/groups/${groupId}/students`, { studentIds: [profileId] });
  beforeEach(async () => {
    await queue.obliterate({ force: true });
    await prisma.payment.deleteMany({ where: { userId } });
    await prisma.subscription.deleteMany({ where: { userId } });
    await prisma.offlinePayment.deleteMany({ where: { studentId: profileId } });
    await prisma.studentProfile.update({ where: { id: profileId }, data: { groupId: null } });
  });
  afterAll(async () => {
    await cleanup();
    await queue.close();
    await prisma.$disconnect();
    await app?.close();
  });

  it("«Obuna berish» → «Qaytarish»: obuna ham, pul ham yoʻq, oʻquvchiga hech narsa bormaydi; tarixda qoladi", async () => {
    const { paymentId } = await grant();
    expect(await texts(TG.student)).toHaveLength(1);
    const held = (await queue.getJobs(["delayed"])).find((j) => String(j.data.chatId) === String(TG.student));
    expect(held?.opts.delay).toBeGreaterThan(10_000); // «Qaytarish» turgan 10 soniyadan keyin

    expect((await req("POST", `/admin/payments/${paymentId}/undo`)).statusCode).toBe(200);
    expect(await texts(TG.student)).toEqual([]);
    const p = await pay(paymentId);
    expect([p.status, p.subscription?.status]).toEqual(["REJECTED", "CANCELLED"]);
    expect((await card()).payments[0]).toMatchObject({ id: paymentId, amountUzs: 200_000, revoked: "Xato bosildi" });
    expect((await req("POST", `/admin/payments/${paymentId}/undo`)).statusCode).toBe(409); // ikki marta emas
  });

  it("chek tasdiqlandi → «Qaytarish»: chek yana tasdiq kutadi va qayta tasdiqlanadi", async () => {
    const id = await upload(`planId=${planId}`);
    await queue.obliterate({ force: true });
    expect((await req("POST", `/admin/payments/${id}/approve`)).statusCode).toBe(200);
    expect((await req("POST", `/admin/payments/${id}/undo`)).statusCode).toBe(200);
    expect(await texts(TG.student)).toEqual([]);
    expect(await pay(id)).toMatchObject({ status: "PENDING", subscriptionId: null, reviewNote: null });
    expect((await req("GET", "/me", undefined, S)).json().subscription).toBeNull();

    expect((await req("POST", `/admin/payments/${id}/approve`)).statusCode).toBe(200);
    expect((await req("GET", "/me", undefined, S)).json().subscription).not.toBeNull();
  });

  it("guruh cheki tasdiqlandi → «Qaytarish»: oylik toʻlov ham olinadi, ota-onaga ham xabar bormaydi", async () => {
    await joinGroup();
    const id = await upload("group=1");
    await queue.obliterate({ force: true });
    expect((await req("POST", `/admin/payments/${id}/approve`)).statusCode).toBe(200);
    expect(await prisma.offlinePayment.count({ where: { studentId: profileId } })).toBe(1);
    expect((await req("POST", `/admin/payments/${id}/undo`)).statusCode).toBe(200);
    expect(await prisma.offlinePayment.count({ where: { studentId: profileId } })).toBe(0);
    expect(await pay(id)).toMatchObject({ status: "PENDING", offlineMonth: null });
    expect([...(await texts(TG.student)), ...(await texts(TG.parent))]).toEqual([]);
  });

  it("obuna bekor qilinsa: qoʻlda yozilgan puli birga ketadi, haqiqiy chekda ustozdan soʻraladi", async () => {
    const subs = async () => (await req("GET", "/admin/subscriptions")).json().active.filter((s: { student: { id: string } }) => s.student.id === userId);
    const byHand = await grant();
    let [s] = await subs();
    expect(s.asksMoney).toBe(false);
    expect((await req("POST", `/admin/subscriptions/${s.id}/cancel`)).json()).toMatchObject({ money: true });
    expect((await pay(byHand.paymentId)).status).toBe("REJECTED");

    for (const money of [false, true]) {
      const id = await upload(`planId=${planId}`);
      await req("POST", `/admin/payments/${id}/approve`);
      [s] = await subs();
      expect(s.asksMoney).toBe(true);
      expect((await req("POST", `/admin/subscriptions/${s.id}/cancel`, { money })).json()).toMatchObject({ money });
      const p = await pay(id);
      expect([p.status, p.subscription?.status]).toEqual([money ? "REJECTED" : "APPROVED", "CANCELLED"]);
    }
  });

  it("bekor qilishda sabab shart emas; xabar ketib boʻlgan boʻlsa oʻquvchi bekor qilinganini biladi", async () => {
    const { paymentId } = await grant();
    await queue.obliterate({ force: true }); // birinchi xabar allaqachon ketgan
    expect((await req("POST", `/admin/payments/${paymentId}/revoke`)).statusCode).toBe(200);
    const [text] = await texts(TG.student);
    expect(text).toContain("Toʻlov bekor qilindi");
    expect(text).toContain("Xato bosildi");
  });

  it("guruh toʻlovi: «Toʻladi» darrov qaytarilsa ota-onaga xabar bormaydi; kartada bekor qilingani koʻrinadi", async () => {
    await joinGroup();
    const today = tashkentToday();
    const body = { studentId: profileId, periodStart: today, periodEnd: addDays(today, 29), paidOn: today, note: "Naqd" };
    const month = today.slice(0, 7);
    const marked = (await req("PUT", "/admin/offline-payments", { ...body, amountUzs: 300_000 })).json();
    expect(marked.created).toBe(true);
    expect(await texts(TG.parent)).toHaveLength(1);
    expect((await req("DELETE", `/admin/offline-payments/${profileId}/${month}?whole=1`)).statusCode).toBe(200);
    expect(await texts(TG.parent)).toEqual([]);

    const b = await card();
    expect(b.cancelledMonths[0]).toMatchObject({ month, amountUzs: 300_000 });
    expect(b.offlineMonths.some((m: { paid: boolean }) => m.paid)).toBe(false);

    // Tahrir yangi toʻlov emas: UI «Qaytarish» taklif qilmaydi
    await req("PUT", "/admin/offline-payments", { ...body, amountUzs: 500_000 });
    expect((await req("PUT", "/admin/offline-payments", { ...body, amountUzs: 500_000, note: "Karta" })).json().created).toBeFalsy();
    expect(await prisma.offlinePayment.findFirst({ where: { studentId: profileId } })).toMatchObject({ amountUzs: 500_000 });
  });

  it("qarzdorlik gapi kartada va Excel'da bir xil: qaysi kundan va necha kun", async () => {
    await joinGroup();
    const start = addDays(tashkentToday(), -56);
    await prisma.studentProfile.update({ where: { id: profileId }, data: { startedOn: new Date(`${start}T00:00:00Z`) } });
    const text = debtSince(start, tashkentToday());
    expect(text).toContain("56\u00a0kun");
    const { url } = (await req("POST", "/admin/downloads/link", { kind: "export-all" })).json();
    const files = unzipSync(new Uint8Array((await app.inject({ method: "GET", url })).rawPayload));
    const sheets = Object.entries(files).flatMap(([name, body]) => (name.endsWith(".xml") ? [strFromU8(body)] : []));
    expect(sheets.some((x) => x.includes(text))).toBe(true);
    expect(debtText((await card()).debt).sub).toBe(text);
  });
});
