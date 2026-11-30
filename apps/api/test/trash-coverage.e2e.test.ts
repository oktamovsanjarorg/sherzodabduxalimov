import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { currentMonth } from "@onatili/shared";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { OWNER, createApp, login, parentTgId } from "./helpers";

const prisma = new PrismaClient();
const TG = { owner: 900002101, student: 900002102 };
const TAG = "E2E-trashcov";
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(300, 7)]);
const MEDIA = process.env.E2E_MEDIA_DIR ?? "/tmp/onatili-e2e-media";

async function cleanup() {
  await prisma.goldEssay.deleteMany({ where: { topic: { startsWith: TAG } } });
  await prisma.user.deleteMany({ where: { telegramId: { in: [...Object.values(TG).map(BigInt), parentTgId(TG.student)] } } });
}

/** Korzinkaga hamma o'chirish tushadimi: to'lov belgisi, ota-ona ulanishi, sinov essesi; tiklash/o'chirish audit jurnalida */
describe("Korzinka qamrovi (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  let ownerId: string;
  let studentId: string;
  const req = (method: "GET" | "POST" | "PUT" | "DELETE", url: string, payload?: object) => app.inject({ method, url: `/api${url}`, headers: H, payload });
  const item = async (kind: string) =>
    (await req("GET", "/admin/trash")).json().find((x: { kind: string; title: string }) => x.kind === kind && x.title.includes(TAG));
  const audited = (action: string, kind: string) =>
    prisma.auditLog.count({ where: { action, actorId: ownerId, meta: { path: ["kind"], equals: kind }, createdAt: { gte: new Date(Date.now() - 60_000) } } });

  beforeAll(async () => {
    await cleanup();
    app = await createApp();
    const o = await login(app, TG.owner, "Ega", OWNER);
    H = o.headers;
    ownerId = o.userId;
    const s = await login(app, TG.student, `${TAG} Bekzod`);
    await prisma.user.update({ where: { id: s.userId }, data: { firstName: `${TAG} Bekzod` } });
    studentId = (await prisma.studentProfile.findUniqueOrThrow({ where: { userId: s.userId } })).id;
  });
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
    await app?.close();
  });

  it("offline to'lov belgisi olib tashlansa summasi bilan korzinkaga tushadi va tiklanadi", async () => {
    const month = currentMonth();
    // login() shu oy to'lovini yozib qo'ygan: summa va izoh qo'shamiz
    await prisma.offlinePayment.update({ where: { studentId_month: { studentId, month } }, data: { amountUzs: 300000, note: "naqd" } });
    expect((await req("DELETE", `/admin/offline-payments/${studentId}/${month}`)).statusCode).toBe(200);
    expect(await prisma.offlinePayment.count({ where: { studentId, month } })).toBe(0);

    const it = await item("OFFLINE_PAYMENT");
    expect(it.title).toMatch(/300/);
    expect((await req("POST", `/admin/trash/${it.id}/restore`)).statusCode).toBe(200);
    expect(await prisma.offlinePayment.findUniqueOrThrow({ where: { studentId_month: { studentId, month } } })).toMatchObject({
      amountUzs: 300000,
      note: "naqd",
    });
    expect(await audited("trash.restore", "OFFLINE_PAYMENT")).toBe(1);

    // Shu oy qayta belgilangan bo'lsa eskisini tiklash tushunarli xato beradi
    await req("DELETE", `/admin/offline-payments/${studentId}/${month}`);
    await prisma.offlinePayment.create({ data: { studentId, month, amountUzs: 250000 } });
    const again = await item("OFFLINE_PAYMENT");
    const r = await req("POST", `/admin/trash/${again.id}/restore`);
    expect(r.statusCode).toBe(409);
    expect(r.json().message).toMatch(/qayta belgilangan/);
    expect((await req("DELETE", `/admin/trash/${again.id}`)).statusCode).toBe(200);
    expect(await audited("trash.purge", "OFFLINE_PAYMENT")).toBe(1);
  });

  it("ota-ona ulanishi o'chirilsa korzinkadan tiklanadi", async () => {
    const link = await prisma.parentLink.findFirstOrThrow({ where: { studentId } });
    expect((await req("DELETE", `/admin/parent-links/${link.id}`)).statusCode).toBe(200);
    expect(await prisma.parentLink.count({ where: { studentId } })).toBe(0);
    const it = await item("PARENT_LINK");
    expect((await req("POST", `/admin/trash/${it.id}/restore`)).statusCode).toBe(200);
    expect(await prisma.parentLink.findUniqueOrThrow({ where: { id: link.id } })).toMatchObject({ status: "APPROVED" });
  });

  it("sinov to'plami essesi rasmlari bilan saqlanadi; rasmlar faqat butunlay o'chirilganda o'chadi", async () => {
    const g = (await req("POST", "/admin/gold", { topic: `${TAG} esse`, consent: true })).json();
    await app.inject({ method: "POST", url: `/api/admin/gold/${g.id}/pages`, headers: { ...H, "content-type": "image/jpeg" }, payload: JPEG });
    const file = join(MEDIA, (await prisma.goldEssay.findUniqueOrThrow({ where: { id: g.id } })).imageUrls[0]);
    expect(existsSync(file)).toBe(true);

    expect((await req("DELETE", `/admin/gold/${g.id}`)).statusCode).toBe(200);
    expect(existsSync(file)).toBe(true);
    const it = await item("GOLD_ESSAY");
    expect((await req("POST", `/admin/trash/${it.id}/restore`)).statusCode).toBe(200);
    expect((await req("GET", `/admin/gold/${g.id}/pages/0`)).rawPayload.equals(JPEG)).toBe(true);

    await req("DELETE", `/admin/gold/${g.id}`);
    await req("DELETE", `/admin/trash/${(await item("GOLD_ESSAY")).id}`);
    expect(existsSync(file)).toBe(false);
  });
});
