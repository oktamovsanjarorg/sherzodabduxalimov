import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { addDays, type ChatReceiptView, defaultPeriodEnd, monthOfYmd, tashkentToday } from "@onatili/shared";
import { internalKey } from "@onatili/shared/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { dateCol } from "../src/billing/offline-period";
import { BOT_TOKEN, OWNER, createApp, login } from "./helpers";

const prisma = new PrismaClient();
const TG = { owner: 900003201, student: 900003203 };
const ALL = Object.values(TG).map(BigInt);
const TAG = "E2E-tiklash-pul";
const FEE = 500_000;
const start = addDays(tashkentToday(), -12);
const month = monthOfYmd(start);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(300, 7)]);

async function cleanup() {
  await prisma.payment.deleteMany({ where: { user: { telegramId: { in: ALL } } } });
  await prisma.trashItem.deleteMany({ where: { title: { contains: TAG } } });
  await prisma.user.deleteMany({ where: { telegramId: { in: ALL } } });
  await prisma.group.deleteMany({ where: { name: { startsWith: TAG } } });
}

describe("Korzinkadan pul tiklash va chek (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  let S: Record<string, string>;
  let studentId = "";
  let userId = "";
  let n = 100;
  const req = (method: "GET" | "POST" | "PUT" | "DELETE", url: string, payload?: object) => app.inject({ method, url: `/api${url}`, headers: H, payload });
  const row = () => prisma.offlinePayment.findUnique({ where: { studentId_month: { studentId, month } }, include: { parts: true } });
  const trash = async (kind: string) =>
    (await req("GET", "/admin/trash")).json().filter((x: { kind: string; title: string }) => x.kind === kind && x.title.includes(TAG)) as { id: string }[];
  const sendChek = async () => {
    await app.inject({
      method: "POST",
      url: "/api/internal/inbox",
      headers: { "x-internal-key": internalKey(BOT_TOKEN) },
      payload: { telegramId: TG.student, messageId: ++n, media: { kind: "photo", fileId: "CHEK" } },
    });
    const list = (await req("GET", "/admin/chat-receipts?status=PENDING")).json() as ChatReceiptView[];
    return list.find((x) => x.from.userId === userId)!.id;
  };
  const accept = (id: string, kind: "REST" | "PERIOD", amountUzs: number) =>
    req("POST", `/admin/chat-receipts/${id}/accept`, { lines: [{ studentId, kind, month, start, end: defaultPeriodEnd(start), amountUzs }] });
  const status = async (id: string) => (await prisma.chatReceipt.findUniqueOrThrow({ where: { id } })).status;

  beforeAll(async () => {
    await cleanup();
    app = await createApp();
    H = (await login(app, TG.owner, "Ega", OWNER)).headers;
    const s = await login(app, TG.student, `${TAG} Aziza`, undefined, { withParent: false });
    S = s.headers;
    userId = s.userId;
    const groupId = (await prisma.group.create({ data: { name: `${TAG} guruh`, monthlyFeeUzs: FEE } })).id;
    studentId = (await prisma.studentProfile.findUniqueOrThrow({ where: { userId } })).id;
    await prisma.studentProfile.update({ where: { id: studentId }, data: { groupId, mode: "OFFLINE", startedOn: dateCol(start) } });
  });
  beforeEach(async () => {
    await prisma.offlinePayment.deleteMany({ where: { studentId } });
    await prisma.chatMessage.deleteMany({ where: { userId } });
    await prisma.trashItem.deleteMany({ where: { title: { contains: TAG } } });
  });
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
    await app?.close();
  });

  it("chekdan qayta yozilgan bo'lak pul Korzinkadan ikkinchi marta tiklanmaydi: tushunarli javob", async () => {
    await req("PUT", "/admin/offline-payments", { studentId, periodStart: start, amountUzs: 200_000, paidOn: start, note: "Naqd" });
    const id = await sendChek();
    expect((await accept(id, "REST", 100_000)).statusCode).toBe(200);
    expect((await req("POST", `/admin/chat-receipts/${id}/undo`)).statusCode).toBe(200);
    expect((await accept(id, "REST", 100_000)).statusCode).toBe(200);
    const [item] = await trash("OFFLINE_PART");
    const r = await req("POST", `/admin/trash/${item!.id}/restore`);
    expect(r.statusCode).toBe(409);
    expect((await row())?.amountUzs).toBe(300_000);
  });

  it("chekdan yozilgan to'lov tiklansa, chek yana «kutmoqda» bo'lib qolmaydi", async () => {
    const id = await sendChek();
    expect((await accept(id, "PERIOD", FEE)).statusCode).toBe(200);
    expect((await req("POST", `/admin/chat-receipts/${id}/undo`)).statusCode).toBe(200);
    expect(await status(id)).toBe("PENDING");
    const [item] = await trash("OFFLINE_PAYMENT");
    expect((await req("POST", `/admin/trash/${item!.id}/restore`)).statusCode).toBe(200);
    expect((await row())?.amountUzs).toBe(FEE);
    expect(await status(id)).toBe("ACCEPTED");
  });

  it("esse uchun chek qayta yuborilganda rad etilgani (yozuvi va rasmi) saqlanadi", async () => {
    await req("PUT", "/admin/billing-settings", { number: "8600123456789012", holder: "Test Egasi" });
    const essay = await prisma.essay.create({
      data: { userId, prompt: `${TAG} mavzu`, text: "matn", mode: "TEACHER", status: "AWAITING_PAYMENT", priceUzs: 20_000 } as never,
    });
    const send = () =>
      app.inject({ method: "POST", url: `/api/billing/payments?essay=${essay.id}`, headers: { ...S, "content-type": "image/jpeg" }, payload: JPEG });
    let first = await send();
    if (first.statusCode > 299)
      first = await app.inject({
        method: "POST",
        url: `/api/billing/payments?essayId=${essay.id}`,
        headers: { ...S, "content-type": "image/jpeg" },
        payload: JPEG,
      });
    expect(first.statusCode, first.body).toBeLessThan(300);
    expect((await req("POST", `/admin/payments/${first.json().id}/reject`, { reason: "Rasm xira" })).statusCode).toBe(200);
    const second = await app.inject({ method: "POST", url: first.raw.req.url!, headers: { ...S, "content-type": "image/jpeg" }, payload: JPEG });
    expect(second.statusCode, second.body).toBeLessThan(300);
    expect(await prisma.payment.count({ where: { id: first.json().id } })).toBe(1);
    expect((await req("GET", `/admin/payments/${first.json().id}/receipt`)).statusCode).toBe(200);
  });
});
