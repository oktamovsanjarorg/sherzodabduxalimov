import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { ESSAY_RUBRIC } from "@onatili/shared";
import { Queue } from "bullmq";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { normalize } from "../src/ai/deepseek";
import { ESSAY_AI_QUEUE } from "../src/ai/queue";
import { gradeEssayJob, markEssayFailed } from "../src/essays/ai-runner";
import { redisConnection } from "../src/media/queue";
import { OWNER, createApp, login } from "./helpers";

const prisma = new PrismaClient();
const TG = { owner: 900001401, student: 900001402, helper: 900001403 };
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(300, 7)]);
const aiQ = new Queue(ESSAY_AI_QUEUE, { prefix: "onatili-e2e", connection: redisConnection(process.env.REDIS_URL ?? "redis://localhost:6381") });
const ENV_KEYS = ["AI_PROVIDER", "DEEPSEEK_API_KEY", "GEMINI_API_KEY"] as const;
const savedEnv = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
const PROMPT = "Kitob o'qishning foydasi haqida fikringiz";
const TEXT = "Kitob insonning eng yaqin do'sti hisoblanadi. ".repeat(20);
const grade = async () => normalize({ special: null, criteria: [{ key: "views", score: 1.5, comment: null }], feedback: "", mistakes: [] });

async function cleanup() {
  await prisma.user.deleteMany({ where: { telegramId: { in: Object.values(TG).map(BigInt) } } });
}

describe("Esse kiritish: ustoz o'quvchining essesini offline testsiz kiritadi (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  let S: Record<string, string>;
  let studentId = "";
  const req = (method: "GET" | "POST" | "DELETE", url: string, payload?: object, headers = H) => app.inject({ method, url: `/api${url}`, headers, payload });
  const img = (id: string) =>
    app.inject({ method: "POST", url: `/api/admin/essay-entry/${id}/pages`, headers: { ...H, "content-type": "image/jpeg" }, payload: JPEG });

  beforeAll(async () => {
    await cleanup();
    await aiQ.obliterate({ force: true });
    // AI yoqilgan deb turadi; haqiqiy chaqiruv yo'q: runner soxta funksiya bilan chaqiriladi
    Object.assign(process.env, { AI_PROVIDER: "deepseek", DEEPSEEK_API_KEY: "test", GEMINI_API_KEY: "test" });
    app = await createApp();
    H = (await login(app, TG.owner, "Ega", OWNER)).headers;
    const s = await login(app, TG.student, "Zuhra");
    S = s.headers;
    studentId = (await prisma.user.findUniqueOrThrow({ where: { telegramId: BigInt(TG.student) } })).id;
  });
  afterAll(async () => {
    await cleanup();
    for (const k of ENV_KEYS)
      if (savedEnv[k] === undefined) delete process.env[k];
      else process.env[k] = savedEnv[k];
    await aiQ.close();
    await prisma.$disconnect();
    await app?.close();
  });

  it("o'quvchi qidiriladi; o'quvchi bu yo'lni ishlata olmaydi", async () => {
    expect((await req("GET", "/admin/essay-entry/students?q=Zuhra")).json()).toEqual([expect.objectContaining({ userId: studentId, name: "Zuhra" })]);
    expect((await req("GET", "/admin/essay-entry/students?q=Zuhra", undefined, S)).statusCode).toBe(403);
    expect((await req("POST", "/admin/essay-entry", { userId: studentId, prompt: PROMPT }, S)).statusCode).toBe(403);
  });

  it("varoq rasmlari: AI faqat «AI tekshirsin»da ishlaydi; o'quvchiga ustoz baholagach ko'rinadi", async () => {
    const e = (await req("POST", "/admin/essay-entry", { userId: studentId, prompt: PROMPT })).json();
    expect(e).toMatchObject({ status: "DRAFT", pages: 0 });
    // Varoqsiz tekshirib bo'lmaydi
    expect((await req("POST", `/admin/essay-entry/${e.id}/check`)).statusCode).toBe(400);
    expect((await img(e.id)).json()).toMatchObject({ pages: 1 });
    expect((await img(e.id)).json()).toMatchObject({ pages: 2 });
    // Varoq yuklash AI'ni o'zi ishga tushirmaydi
    expect((await aiQ.getJobs(["waiting", "delayed"])).length).toBe(0);
    // O'quvchi qoralamani ko'rmaydi va o'zgartira olmaydi
    expect((await req("GET", "/essays", undefined, S)).json()).toEqual([]);
    expect((await req("DELETE", `/essays/${e.id}`, undefined, S)).statusCode).toBe(404);

    expect((await req("POST", `/admin/essay-entry/${e.id}/check`)).json()).toMatchObject({ status: "AI_CHECKING", pages: 2 });
    expect((await aiQ.getJobs(["waiting"])).map((j) => j.data)).toEqual([{ essayId: e.id }]);
    expect((await req("POST", `/admin/essay-entry/${e.id}/check`)).statusCode).toBe(409);
    // O'quvchining kunlik bepul limitiga kirmaydi
    expect((await req("GET", "/essays/config", undefined, S)).json().aiUsedToday).toBe(0);

    // AI natijasi o'quvchiga yuborilmaydi
    await prisma.essay.update({ where: { id: e.id }, data: { text: TEXT } });
    const sent: string[] = [];
    expect(await gradeEssayJob(prisma, e.id, grade, async (_c, t) => void sent.push(t), undefined)).toBe(1.5);
    expect(sent).toEqual([]);
    expect((await req("GET", "/essays", undefined, S)).json()).toEqual([]);
    expect((await req("GET", `/essays/${e.id}`, undefined, S)).statusCode).toBe(404);

    // Xodim «Barcha esselar»da ko'radi: kim kiritgani bilan
    const row = (await req("GET", "/admin/essay-log?days=30")).json().find((r: { id: string }) => r.id === e.id);
    expect(row).toMatchObject({ enteredBy: "Ega", ai: { score: 1.5 } });
    expect((await req("GET", `/admin/essay-log/${e.id}`)).json()).toMatchObject({ enteredBy: "Ega", status: "AI_CHECKED" });

    // Ustoz baholaydi: shundan keyin o'quvchi ko'radi
    const criteria = ESSAY_RUBRIC.map((c) => ({ key: c.key, score: 1 }));
    expect((await req("POST", `/admin/hw-essays/${e.id}/review`, { criteria })).statusCode).toBe(200);
    expect((await req("GET", "/essays", undefined, S)).json()).toEqual([expect.objectContaining({ id: e.id, score: { total: 12, max: 24 } })]);
    expect((await req("GET", `/essays/${e.id}`, undefined, S)).statusCode).toBe(200);
    // Tekshirilgan esseni o'chirib bo'lmaydi
    expect((await req("DELETE", `/admin/essay-entry/${e.id}`)).statusCode).toBe(409);
  });

  it("matn bilan; AI xato bersa qayta yuboriladi; bekor qilinsa o'chadi", async () => {
    await aiQ.obliterate({ force: true });
    expect((await req("POST", "/admin/essay-entry", { userId: studentId, prompt: PROMPT, text: "juda qisqa" })).statusCode).toBe(400);
    const e = (await req("POST", "/admin/essay-entry", { userId: studentId, prompt: PROMPT, text: TEXT })).json();
    // Matnli essega rasm qo'shilmaydi
    expect((await img(e.id)).statusCode).toBe(409);
    expect((await req("POST", `/admin/essay-entry/${e.id}/check`)).json().status).toBe("AI_CHECKING");
    await markEssayFailed(prisma, e.id, "timeout");
    expect((await req("POST", `/admin/essay-entry/${e.id}/check`)).json().status).toBe("AI_CHECKING");
    await markEssayFailed(prisma, e.id, "timeout");
    expect((await req("DELETE", `/admin/essay-entry/${e.id}`)).json()).toEqual({ ok: true });
    expect(await prisma.essay.findUnique({ where: { id: e.id } })).toBeNull();

    // O'quvchining o'z essesi bu yo'l bilan o'zgartirilmaydi
    const own = await prisma.essay.create({ data: { userId: studentId, mode: "AI", prompt: PROMPT, text: TEXT, status: "DRAFT" } });
    expect((await req("POST", `/admin/essay-entry/${own.id}/check`)).statusCode).toBe(404);
    expect((await req("DELETE", `/admin/essay-entry/${own.id}`)).statusCode).toBe(404);
    // O'quvchi bo'lmagan foydalanuvchiga kiritilmaydi
    const owner = await prisma.user.findUniqueOrThrow({ where: { telegramId: BigInt(TG.owner) } });
    expect((await req("POST", "/admin/essay-entry", { userId: owner.id, prompt: PROMPT, text: TEXT })).statusCode).toBe(404);
    await aiQ.obliterate({ force: true });
  });
});
