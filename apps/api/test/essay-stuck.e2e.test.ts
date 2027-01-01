import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { ESSAY_RUBRIC } from "@onatili/shared";
import { Queue, Worker } from "bullmq";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { normalize } from "../src/ai/deepseek";
import { ESSAY_AI_QUEUE } from "../src/ai/queue";
import { assessEssay, gradeEssayJob } from "../src/essays/ai-runner";
import { isFinal } from "../src/common/job-final";
import { redisConnection } from "../src/media/queue";
import { OWNER, createApp, login } from "./helpers";

const prisma = new PrismaClient();
const TG = { owner: 900007101, student: 900007102, staff: 900007103 };
const MEDIA = process.env.E2E_MEDIA_DIR ?? "/tmp/onatili-e2e-media";
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(300, 7)]);
const conn = () => redisConnection(process.env.REDIS_URL ?? "redis://localhost:6381");
const aiQ = new Queue(ESSAY_AI_QUEUE, { prefix: "onatili-e2e", connection: conn() });
const PROMPT = "Kitob o'qishning foydasi haqida fikringiz";
const criteria = ESSAY_RUBRIC.map((c) => ({ key: c.key, score: 1 }));
const KEYS = ["AI_PROVIDER", "DEEPSEEK_API_KEY", "DEEPSEEK_ENABLED", "GEMINI_API_KEY"] as const;
const saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
const cleanup = () => prisma.user.deleteMany({ where: { telegramId: { in: Object.values(TG).map(BigInt) } } });

/** 1.01.2027 tekshiruvi: esse qotib qolmaydi, varaq fayli va ovoz himoyasi */
describe("esse: qotmaydi va yo'qolmaydi (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  let S: Record<string, string>;
  let studentId = "";
  const req = (method: "GET" | "POST" | "PUT" | "DELETE", url: string, payload?: object, headers = H) =>
    app.inject({ method, url: `/api${url}`, headers, payload });
  const img = (id: string) =>
    app.inject({ method: "POST", url: `/api/admin/essay-entry/${id}/pages`, headers: { ...H, "content-type": "image/jpeg" }, payload: JPEG });
  const entry = async (pages = 1) => {
    const e = (await req("POST", "/admin/essay-entry", { userId: studentId, prompt: PROMPT })).json();
    for (let i = 0; i < pages; i++) await img(e.id);
    return e.id as string;
  };

  beforeAll(async () => {
    await cleanup();
    await aiQ.obliterate({ force: true });
    Object.assign(process.env, { AI_PROVIDER: "deepseek", DEEPSEEK_API_KEY: "test", DEEPSEEK_ENABLED: "1", GEMINI_API_KEY: "test" });
    app = await createApp();
    H = (await login(app, TG.owner, "Ega", OWNER)).headers;
    const s = await login(app, TG.student, "Zztalaba");
    S = s.headers;
    studentId = s.userId;
  });
  afterAll(async () => {
    await cleanup();
    for (const k of KEYS)
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    await aiQ.close();
    await prisma.$disconnect();
    await app?.close();
  });

  it("o'quvchi Korzinkaga tushib tiklansa, AI tekshirayotgan kiritilgan esse qotib qolmaydi", async () => {
    const id = await entry();
    expect((await req("POST", `/admin/essay-entry/${id}/check`)).json().status).toBe("AI_CHECKING");
    const sp = await prisma.studentProfile.findUniqueOrThrow({ where: { userId: studentId } });
    expect((await req("DELETE", `/admin/students/${sp.id}?force=1`)).statusCode).toBe(200);
    // Navbatdagi ish o'chirilgan esseni topmay tugaydi
    expect(
      await gradeEssayJob(
        prisma,
        id,
        async () => normalize({ criteria: [] }),
        async () => {},
        undefined,
      ),
    ).toBeNull();
    await aiQ.obliterate({ force: true });
    const t = await prisma.trashItem.findFirstOrThrow({ where: { kind: "STUDENT", entityId: studentId } });
    expect((await req("POST", `/admin/trash/${t.id}/restore`)).statusCode).toBe(200);
    expect((await prisma.essay.findUniqueOrThrow({ where: { id } })).status).toBe("AI_FAILED");
    expect((await req("POST", `/admin/essay-entry/${id}/check`)).json().status).toBe("AI_CHECKING");
    await aiQ.obliterate({ force: true });
  });

  it("worker ikki marta o'chib qolsa (stalled), bu oxirgi urinish deb bilinadi", async () => {
    const name = "zz-stall";
    const q = new Queue(name, { prefix: "zz", connection: conn(), defaultJobOptions: { attempts: 3, backoff: { type: "exponential", delay: 10_000 } } });
    await q.obliterate({ force: true });
    await q.add("grade", { essayId: "x" }, { jobId: "x" });
    const w = new Worker(name, () => new Promise(() => {}), {
      prefix: "zz",
      connection: conn(),
      concurrency: 3,
      lockDuration: 400,
      stalledInterval: 500,
      skipLockRenewal: true,
    });
    const r = await new Promise<{ last: boolean; made: number; msg: string }>((ok) =>
      w.on("failed", (job, err) => ok({ last: isFinal(job!), made: job!.attemptsMade, msg: err.message })),
    );
    await w.close(true);
    await q.obliterate({ force: true });
    await q.close();
    expect(r).toMatchObject({ last: true, made: 1 });
  }, 30_000);

  it("oddiy xatoda qayta urinish bor: oxirgi deb sanalmaydi", async () => {
    const q = new Queue("zz-retry", { prefix: "zz", connection: conn(), defaultJobOptions: { attempts: 2, backoff: 50 } });
    await q.obliterate({ force: true });
    await q.add("grade", {});
    const seen: boolean[] = [];
    const w = new Worker("zz-retry", () => Promise.reject(new Error("vaqtincha")), { prefix: "zz", connection: conn() });
    await new Promise<void>((ok) => w.on("failed", (job) => void (seen.push(isFinal(job!)), seen.length === 2 && ok())));
    await w.close(true);
    await q.obliterate({ force: true });
    await q.close();
    expect(seen).toEqual([false, true]);
  }, 30_000);

  it("ustoz olib tashlagan varaq fayli diskda qoladi va jurnalga yoziladi", async () => {
    const id = await entry(2);
    const [f] = (await prisma.essay.findUniqueOrThrow({ where: { id } })).imageUrls;
    expect(existsSync(join(MEDIA, f!))).toBe(true);
    expect((await req("DELETE", `/admin/essay-entry/${id}/pages/0`)).statusCode).toBe(200);
    const log = await prisma.auditLog.findFirstOrThrow({ where: { entityId: id, action: "essay.enter.page.delete" } });
    expect(log.meta).toMatchObject({ n: 0, file: f });
    expect(existsSync(join(MEDIA, f!))).toBe(true);
  });

  it("«Esselar» ruxsati yo'q xodim ovozli izohni ocholmaydi", async () => {
    await login(app, TG.staff, "Yordamchi");
    await prisma.user.update({ where: { telegramId: BigInt(TG.staff) }, data: { role: "ASSISTANT", permissions: ["CONTENT"] } });
    const A = (await login(app, TG.staff, "Yordamchi")).headers;
    const id = await entry();
    await req("POST", `/admin/hw-essays/${id}/review`, { criteria });
    await mkdir(join(MEDIA, "voice"), { recursive: true });
    await writeFile(join(MEDIA, "voice/zz.orig.webm"), JPEG);
    const v = await prisma.voiceNote.create({ data: { essayId: id, originalPath: "voice/zz.orig.webm" } });
    expect((await req("GET", `/essays/${id}/pages/0`, undefined, A)).statusCode).toBe(403);
    expect((await req("GET", `/voice/${v.id}`, undefined, S)).statusCode).toBe(200);
    expect((await req("GET", `/voice/${v.id}`, undefined, A)).statusCode).toBe(403);
  });

  it("varaqda 150 so'z bor, 80 tasini AI o'qiy olmagan: «100 so'zdan kam» deb 2 ball qo'yilmaydi", async () => {
    const text = [...Array(70).fill("kitob"), ...Array(80).fill("[?]")].join(" ");
    const r = await assessEssay(
      { prompt: PROMPT, text: null, imageUrls: ["essays/x/1.jpg"] },
      { grade: async () => normalize({ special: null, criteria, feedback: "", mistakes: [] }), read: async () => text },
    );
    expect(r?.result.special ?? null).not.toBe("TOO_SHORT");
  });
});
