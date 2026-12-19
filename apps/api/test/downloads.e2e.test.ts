import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { Queue } from "bullmq";
import { unzipSync } from "fflate";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { redisConnection } from "../src/media/queue";
import { NOTIFY_QUEUE, NotifyService, QUEUE_DOC_MAX, type NotifyJob } from "../src/notify/notify.service";
import { OWNER, createApp, login } from "./helpers";

const prisma = new PrismaClient();
const REDIS = process.env.REDIS_URL ?? "redis://localhost:6381";
const TG = { owner: 900002001, a: 900002002 };
const queue = new Queue<NotifyJob>(NOTIFY_QUEUE, { prefix: "onatili-e2e", connection: redisConnection(REDIS) });

describe("Umumiy yuklash: imzolangan havola + botga hujjat (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  let A: Record<string, string>;
  const post = (payload: object, headers = H) => app.inject({ method: "POST", url: "/api/admin/downloads/link", headers, payload });
  const docs = async () => (await queue.getJobs(["waiting", "delayed", "active"])).filter((j) => j.data.document);

  beforeAll(async () => {
    await prisma.user.deleteMany({ where: { telegramId: { in: Object.values(TG).map(BigInt) } } });
    app = await createApp();
    H = (await login(app, TG.owner, "Ega", OWNER)).headers;
    A = (await login(app, TG.a, "Aziza", "aziza_dl")).headers;
    await queue.obliterate({ force: true });
  });
  afterAll(async () => {
    await queue.obliterate({ force: true });
    await prisma.user.deleteMany({ where: { telegramId: { in: Object.values(TG).map(BigInt) } } });
    await queue.close();
    await prisma.$disconnect();
    await app?.close();
  });

  it("«Hamma ma'lumot»: havola bilan yuklanadi va ustozning chatiga hujjat bo'lib ketadi", async () => {
    const link = (await post({ kind: "export-all" })).json();
    expect(link.bot).toBe(true);
    expect(link.url).toMatch(/^\/api\/admin\/downloads\/file\?t=/);
    const r = await app.inject({ method: "GET", url: link.url });
    expect(r.statusCode).toBe(200);
    expect(r.headers["content-disposition"]).toContain("filename*=UTF-8''");
    expect(Object.keys(unzipSync(new Uint8Array(r.rawPayload)))).toContain("xl/workbook.xml");
    await app.inject({ method: "GET", url: link.url });
    const sent = await docs();
    expect(sent).toHaveLength(1);
    expect(sent[0].data.chatId).toBe(String(TG.owner));
    expect(sent[0].data.document?.name).toMatch(/\.xlsx$/);
    expect(Buffer.from(sent[0].data.document?.base64 ?? "", "base64").equals(r.rawPayload)).toBe(true);
  });

  it("ruxsat: ruxsatsiz foydalanuvchi, noma'lum tur va soxta havola rad etiladi", async () => {
    expect((await post({ kind: "export-all" }, A)).statusCode).toBe(403);
    expect((await post({ kind: "yoq" })).statusCode).toBe(403);
    expect((await app.inject({ method: "GET", url: "/api/admin/downloads/file?t=soxta" })).statusCode).toBe(401);
  });

  it("chat yo'q yoki fayl katta: jim o'tkaziladi, navbatga qo'yilmaydi", async () => {
    const svc = new NotifyService({ REDIS_URL: REDIS, QUEUE_PREFIX: "onatili-e2e" } as never);
    try {
      expect(await svc.sendDocument(null, Buffer.from("x"), "a.xlsx", "izoh", "doc-t1")).toBe(false);
      expect(await svc.sendDocument("1", Buffer.alloc(QUEUE_DOC_MAX + 1), "a.xlsx", "izoh", "doc-t2")).toBe(false);
      expect(await svc.sendDocument("1", Buffer.from("x"), "a.xlsx", "izoh", "doc-t3")).toBe(true);
    } finally {
      await svc.onModuleDestroy();
    }
    expect((await docs()).filter((j) => j.id !== undefined && j.data.chatId === "1")).toHaveLength(1);
  });
});
