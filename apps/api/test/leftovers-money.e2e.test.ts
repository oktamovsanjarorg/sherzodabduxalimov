import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { addDays, type ChatReceiptView, defaultPeriodEnd, monthOfYmd, tashkentToday } from "@onatili/shared";
import { internalKey } from "@onatili/shared/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { dateCol } from "../src/billing/offline-period";
import { BOT_TOKEN, OWNER, createApp, login } from "./helpers";

const prisma = new PrismaClient();
const TG = { owner: 900003101, staff: 900003102, student: 900003103 };
const ALL = Object.values(TG).map(BigInt);
const TAG = "E2E-qoldiq-pul";
const FEE = 500_000;
const today = tashkentToday();
const start = addDays(today, -12);
const month = monthOfYmd(start);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(300, 7)]);

async function cleanup() {
  const users = await prisma.user.findMany({ where: { telegramId: { in: ALL } }, select: { id: true } });
  await prisma.payment.deleteMany({ where: { userId: { in: users.map((u) => u.id) } } });
  await prisma.user.deleteMany({ where: { telegramId: { in: ALL } } });
  await prisma.group.deleteMany({ where: { name: { startsWith: TAG } } });
}

/** 29.12 tekshiruvining pulga oid qoldiqlari: arxivdagi chek, bo'lak pul, ikki xodim, «Qaytarish» */
describe("pul qoldiqlari (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  let A: Record<string, string>;
  let S: Record<string, string>;
  let groupId = "";
  let studentId = "";
  let studentUserId = "";
  let n = 0;
  const req = (method: "GET" | "POST" | "PUT" | "DELETE", url: string, payload?: object, headers = H) =>
    app.inject({ method, url: `/api${url}`, headers, payload });
  const pay = (amountUzs: number, headers = H) =>
    req("PUT", "/admin/offline-payments", { studentId, periodStart: start, amountUzs, paidOn: start, note: "Naqd" }, headers);
  const rest = (amountUzs: number, headers = H) =>
    req("POST", "/admin/offline-payments/rest", { studentId, month, amountUzs, paidOn: today, note: "Naqd", key: `k-${++n}-${Date.now()}` }, headers);
  const undo = (headers = H) => req("DELETE", `/admin/offline-payments/${studentId}/${month}?whole=0&own=1`, undefined, headers);
  const row = () => prisma.offlinePayment.findUnique({ where: { studentId_month: { studentId, month } }, include: { parts: true } });
  const archive = () =>
    prisma.studentProfile.update({ where: { id: studentId }, data: { groupId: null, mode: "ONLINE", finishedAt: new Date(), finishedGroupId: groupId } });
  const trash = async () =>
    (await req("GET", "/admin/trash")).json().filter((x: { kind: string; title: string }) => x.kind === "OFFLINE_PART" && x.title.includes(TAG)) as {
      id: string;
    }[];

  beforeAll(async () => {
    await cleanup();
    app = await createApp();
    H = (await login(app, TG.owner, "Ega", OWNER)).headers;
    await login(app, TG.staff, "Yordamchi");
    await prisma.user.update({ where: { telegramId: BigInt(TG.staff) }, data: { role: "ASSISTANT", permissions: ["PAYMENTS"] } });
    A = (await login(app, TG.staff, "Yordamchi")).headers;
    const s = await login(app, TG.student, `${TAG} Aziza`, undefined, { withParent: false });
    S = s.headers;
    studentUserId = s.userId;
    groupId = (await prisma.group.create({ data: { name: `${TAG} guruh`, monthlyFeeUzs: FEE } })).id;
    studentId = (await prisma.studentProfile.findUniqueOrThrow({ where: { userId: studentUserId } })).id;
  });
  beforeEach(async () => {
    await prisma.offlinePayment.deleteMany({ where: { studentId } });
    await prisma.payment.deleteMany({ where: { userId: studentUserId } });
    await prisma.chatMessage.deleteMany({ where: { userId: studentUserId } });
    await prisma.trashItem.deleteMany({ where: { kind: "OFFLINE_PART", title: { contains: TAG } } });
    await prisma.studentProfile.update({
      where: { id: studentId },
      data: { groupId, mode: "OFFLINE", startedOn: dateCol(start), finishedAt: null, finishedGroupId: null },
    });
  });
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
    await app?.close();
  });

  it("arxivdagi o'quvchining botga yuborgan cheki ro'yxatga chiqadi va tasdiqlanadi", async () => {
    await archive();
    await app.inject({
      method: "POST",
      url: "/api/internal/inbox",
      headers: { "x-internal-key": internalKey(BOT_TOKEN) },
      payload: { telegramId: TG.student, messageId: 71, media: { kind: "photo", fileId: "CHEK" } },
    });
    const list = (await req("GET", "/admin/chat-receipts?status=PENDING")).json() as ChatReceiptView[];
    const r = list.find((x) => x.from.userId === studentUserId);
    expect(r?.students.map((x) => x.studentId)).toEqual([studentId]);
    const line = { studentId, kind: "PERIOD", month, start, end: defaultPeriodEnd(start), amountUzs: FEE };
    expect((await req("POST", `/admin/chat-receipts/${r!.id}/accept`, { lines: [line] })).statusCode).toBe(200);
    expect(await row()).toMatchObject({ amountUzs: FEE, groupId });
  });

  it("arxivga o'tishdan oldin ilovadan yuborilgan chek tasdiqlanadi", async () => {
    await req("PUT", "/admin/billing-settings", { number: "8600123456789012", holder: "Test Egasi" });
    const sent = await app.inject({
      method: "POST",
      url: "/api/billing/payments?group=1",
      headers: { ...S, "content-type": "image/jpeg" },
      payload: JPEG,
    });
    expect(sent.statusCode).toBeLessThan(300);
    await archive();
    expect((await req("POST", `/admin/payments/${sent.json().id}/approve`)).statusCode).toBe(200);
    expect(await row()).toMatchObject({ amountUzs: FEE, groupId });
  });

  it("arxivdagiga qo'lda (cheksiz) yangi oy yozilmaydi: qoida o'zgarmagan", async () => {
    await archive();
    expect((await pay(FEE)).statusCode).toBe(409);
  });

  it("bo'lak pul olib tashlansa Korzinkaga tushadi va jami summasi bilan tiklanadi", async () => {
    await pay(200_000);
    await rest(100_000);
    expect((await req("DELETE", `/admin/offline-payments/${studentId}/${month}`)).statusCode).toBe(200);
    expect(await row()).toMatchObject({ amountUzs: 200_000, parts: [] });
    const [item] = await trash();
    expect(item).toBeDefined();
    expect((await req("POST", `/admin/trash/${item!.id}/restore`)).statusCode).toBe(200);
    const r = await row();
    expect(r).toMatchObject({ amountUzs: 300_000, rest: "WAIT" });
    expect(r?.parts.map((p) => p.amountUzs).sort()).toEqual([100_000, 200_000]);
    expect(await trash()).toEqual([]);
  });

  it("oy qayta to'liq to'langan bo'lsa, eski bo'lak tiklanib pul ikki marta sanalmaydi", async () => {
    await pay(200_000);
    await rest(300_000);
    await req("DELETE", `/admin/offline-payments/${studentId}/${month}`);
    await rest(300_000);
    const [item] = await trash();
    expect((await req("POST", `/admin/trash/${item!.id}/restore`)).statusCode).toBe(409);
    expect((await row())?.amountUzs).toBe(FEE);
  });

  it("ikkinchi xodim o'sha oyni yozsa, ustidan yozilmaydi va ogohlantiriladi", async () => {
    expect((await pay(FEE)).statusCode).toBe(200);
    const second = await pay(300_000, A);
    expect(second.statusCode).toBe(409);
    expect(second.json().message).toContain("yozib boʻlgan");
    expect((await pay(FEE, A)).statusCode).toBe(409);
    expect((await row())?.amountUzs).toBe(FEE);
    // O'zi yozganini o'zi tahrirlashi avvalgidek
    expect((await pay(300_000)).statusCode).toBe(200);
  });

  it("ikki xodim bir lahzada yozsa, bittasi yoziladi, ikkinchisiga ogohlantirish", async () => {
    const codes = (await Promise.all([pay(FEE), pay(300_000, A)])).map((r) => r.statusCode).sort();
    expect(codes).toEqual([200, 409]);
  });

  it("«Qaytarish» boshqa xodim yozgan pulni olmaydi", async () => {
    await pay(200_000);
    expect((await undo(A)).statusCode).toBe(409);
    expect((await row())?.amountUzs).toBe(200_000);
    await rest(100_000, A);
    // Ega «Qaytarish»ni bosdi: o'zining 200 ming puli olinadi, yordamchiniki qoladi
    expect((await undo()).statusCode).toBe(200);
    expect(await row()).toMatchObject({ amountUzs: 100_000, parts: [] });
    expect((await undo()).statusCode).toBe(409);
    expect((await undo(A)).statusCode).toBe(200);
    expect(await row()).toBeNull();
  });
});
