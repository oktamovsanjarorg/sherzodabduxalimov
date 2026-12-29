import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { ESSAY_AI_PAUSED, ESSAY_RUBRIC } from "@onatili/shared";
import { Queue } from "bullmq";
import { NOTIFY_QUEUE, type NotifyJob } from "../src/notify/notify.service";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { normalize } from "../src/ai/deepseek";
import { ESSAY_AI_QUEUE } from "../src/ai/queue";
import { PAUSE_MARK } from "../src/essays/ai-pause";
import { gradeEssayJob, markEssayFailed } from "../src/essays/ai-runner";
import { redisConnection } from "../src/media/queue";
import { OWNER, createApp, login } from "./helpers";

const prisma = new PrismaClient();
const TG = { owner: 900001401, student: 900001402, helper: 900001403 };
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(300, 7)]);
const aiQ = new Queue(ESSAY_AI_QUEUE, { prefix: "onatili-e2e", connection: redisConnection(process.env.REDIS_URL ?? "redis://localhost:6381") });
const ENV_KEYS = ["AI_PROVIDER", "DEEPSEEK_API_KEY", "DEEPSEEK_ENABLED", "GEMINI_API_KEY"] as const;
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
  const req = (method: "GET" | "POST" | "PUT" | "DELETE", url: string, payload?: object, headers = H) =>
    app.inject({ method, url: `/api${url}`, headers, payload });
  const img = (id: string) =>
    app.inject({ method: "POST", url: `/api/admin/essay-entry/${id}/pages`, headers: { ...H, "content-type": "image/jpeg" }, payload: JPEG });

  beforeAll(async () => {
    await cleanup();
    await aiQ.obliterate({ force: true });
    // AI yoqilgan deb turadi; haqiqiy chaqiruv yo'q: runner soxta funksiya bilan chaqiriladi
    Object.assign(process.env, { AI_PROVIDER: "deepseek", DEEPSEEK_API_KEY: "test", DEEPSEEK_ENABLED: "1", GEMINI_API_KEY: "test" });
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
    // Varoq rasmi ham ustoz baholaguncha o'quvchiga ochilmaydi
    expect((await req("GET", `/essays/${e.id}/pages/0`, undefined, S)).statusCode).toBe(404);

    // Xodim «Barcha esselar»da ko'radi: kim kiritgani bilan
    const row = (await req("GET", "/admin/essay-log?days=30")).json().find((r: { id: string }) => r.id === e.id);
    expect(row).toMatchObject({ enteredBy: "Ega", ai: { score: 1.5 } });
    expect((await req("GET", `/admin/essay-log/${e.id}`)).json()).toMatchObject({ enteredBy: "Ega", status: "AI_CHECKED" });

    // Ustoz baholaydi: shundan keyin o'quvchi ko'radi
    const criteria = ESSAY_RUBRIC.map((c) => ({ key: c.key, score: 1 }));
    expect((await req("POST", `/admin/hw-essays/${e.id}/review`, { criteria })).statusCode).toBe(200);
    // O'quvchiga «Ustoz tekshiruvi» bo'lib ko'rinadi
    expect((await req("GET", "/essays", undefined, S)).json()).toEqual([expect.objectContaining({ id: e.id, mode: "TEACHER", score: { total: 12, max: 24 } })]);
    expect((await req("GET", `/essays/${e.id}`, undefined, S)).json()).toMatchObject({ mode: "TEACHER", status: "REVIEWED" });
    expect((await req("GET", `/essays/${e.id}/pages/0`, undefined, S)).statusCode).toBe(200);
    // Baholangan esseden varoq o'chirilsa AI belgilari ham suriladi
    const aiRev = await prisma.essayReview.findFirstOrThrow({ where: { essayId: e.id, source: "AI" } });
    const pg = (tag: string) => ({ strokes: [], marks: [{ x: 0.1, y: 0.1, type: "spelling", note: tag }] });
    await prisma.essayReview.update({ where: { id: aiRev.id }, data: { annotations: { pages: [pg("a"), pg("b")], text: [] } } });
    expect((await req("DELETE", `/admin/essay-entry/${e.id}/pages/0`)).json()).toMatchObject({ pages: 1 });
    const shifted = (await prisma.essayReview.findUniqueOrThrow({ where: { id: aiRev.id } })).annotations as { pages: unknown[] };
    expect(shifted.pages).toEqual([pg("b")]);
    // Adashib kiritilgan bo'lsa baholangandan keyin ham o'chiriladi: korzinkaga, o'quvchi endi ko'rmaydi; tiklasa qaytadi
    expect((await req("DELETE", `/admin/essay-entry/${e.id}`)).json()).toEqual({ ok: true, trashed: true });
    expect((await req("GET", `/essays/${e.id}`, undefined, S)).statusCode).toBe(404);
    const t = await prisma.trashItem.findFirstOrThrow({ where: { kind: "ESSAY", entityId: e.id } });
    expect(t.files.length).toBeGreaterThan(0);
    expect((await req("POST", `/admin/trash/${t.id}/restore`)).statusCode).toBe(200);
    expect((await req("GET", `/essays/${e.id}`, undefined, S)).json()).toMatchObject({ score: { total: 12, max: 24 } });
  });

  it("ustoz AI'siz baholaydi; keyin AI'ga yuborsa ham bahosi joyida; varoq o'chirish, bekor qilish", async () => {
    await aiQ.obliterate({ force: true });
    // Matn endi qabul qilinmaydi: faqat varoq rasmlari
    const e = (await req("POST", "/admin/essay-entry", { userId: studentId, prompt: PROMPT, text: TEXT })).json();
    expect(e).toMatchObject({ status: "DRAFT", pages: 0 });
    expect((await prisma.essay.findUniqueOrThrow({ where: { id: e.id } })).text).toBeNull();
    const criteria = ESSAY_RUBRIC.map((c) => ({ key: c.key, score: 1 }));
    // Varoqsiz baholanmaydi
    expect((await req("POST", `/admin/hw-essays/${e.id}/review`, { criteria })).statusCode).toBe(409);
    await img(e.id);
    await img(e.id);
    expect((await req("DELETE", `/admin/essay-entry/${e.id}/pages/0`)).json()).toMatchObject({ pages: 1 });
    // Qoralama «Barcha esselar»da ko'rinadi va ochiladi
    expect((await req("GET", "/admin/essay-log?days=30")).json().some((r: { id: string }) => r.id === e.id)).toBe(true);
    expect((await req("GET", `/admin/essay-log/${e.id}`)).json()).toMatchObject({ status: "DRAFT", pages: 1 });

    expect((await req("POST", `/admin/hw-essays/${e.id}/review`, { criteria })).statusCode).toBe(200);
    expect((await prisma.essay.findUniqueOrThrow({ where: { id: e.id } })).status).toBe("REVIEWED");
    // Baholangan esse: adashib olingan varoq almashtiriladi, baho va holat joyida qoladi; yagona varoq o'chirilmaydi
    expect((await req("DELETE", `/admin/essay-entry/${e.id}/pages/0`)).statusCode).toBe(409);
    expect((await img(e.id)).statusCode).toBe(201);
    expect((await req("DELETE", `/admin/essay-entry/${e.id}/pages/0`)).json()).toMatchObject({ status: "REVIEWED", pages: 1 });
    expect(await prisma.essayReview.count({ where: { essayId: e.id, source: "TEACHER" } })).toBe(1);
    // O'quvchi ko'radi
    expect((await req("GET", `/essays/${e.id}`, undefined, S)).json()).toMatchObject({ status: "REVIEWED" });

    // Keyin AI'ga yuborsa: ustoz bahosi qoladi, AI bahosi yonida
    expect((await req("POST", `/admin/essay-entry/${e.id}/check`)).json().status).toBe("AI_CHECKING");
    // AI tekshirayotganda o'chirilmaydi
    expect((await req("DELETE", `/admin/essay-entry/${e.id}`)).statusCode).toBe(409);
    // O'quvchiga AI jarayoni ko'rinmaydi
    expect((await req("GET", `/essays/${e.id}`, undefined, S)).json()).toMatchObject({ status: "REVIEWED" });
    await prisma.essay.update({ where: { id: e.id }, data: { text: TEXT } });
    expect(await gradeEssayJob(prisma, e.id, grade, async () => {}, undefined)).toBe(1.5);
    const d = (await req("GET", `/admin/essay-log/${e.id}`)).json();
    expect(d.reviews.map((r: { source: string; totalScore: number }) => [r.source, r.totalScore]).sort()).toEqual([
      ["AI", 1.5],
      ["TEACHER", 12],
    ]);
    // O'quvchi faqat ustoz bahosini ko'radi: AI bahosi va AI o'qigan matn yo'q
    const mine = (await req("GET", `/essays/${e.id}`, undefined, S)).json();
    expect(mine.reviews.map((r: { source: string }) => r.source)).toEqual(["TEACHER"]);
    expect(mine).toMatchObject({ text: null, score: { total: 12, max: 24 } });
    // AI tekshirayotganda varoq o'zgartirilmaydi
    await prisma.essay.update({ where: { id: e.id }, data: { status: "AI_CHECKING" } });
    expect((await img(e.id)).statusCode).toBe(409);
    await prisma.essay.update({ where: { id: e.id }, data: { status: "AI_CHECKED" } });
    // AI bir marta: ikkinchi marta yuborilmaydi
    expect((await req("POST", `/admin/essay-entry/${e.id}/check`)).statusCode).toBe(409);

    // AI xato bersa qayta yuboriladi; bekor qilinsa o'chadi
    const f = (await req("POST", "/admin/essay-entry", { userId: studentId, prompt: PROMPT })).json();
    await img(f.id);
    expect((await req("POST", `/admin/essay-entry/${f.id}/check`)).json().status).toBe("AI_CHECKING");
    await markEssayFailed(prisma, f.id, "timeout");
    expect((await req("POST", `/admin/essay-entry/${f.id}/check`)).json().status).toBe("AI_CHECKING");
    await markEssayFailed(prisma, f.id, "timeout");
    // Hali baholanmagan, lekin varag'i bor esse ham korzinkaga tushadi va varag'i bilan tiklanadi
    expect((await req("DELETE", `/admin/essay-entry/${f.id}`)).json()).toEqual({ ok: true, trashed: true });
    expect(await prisma.essay.findUnique({ where: { id: f.id } })).toBeNull();
    const gone = await prisma.trashItem.findFirstOrThrow({ where: { kind: "ESSAY", entityId: f.id } });
    expect((await req("POST", `/admin/trash/${gone.id}/restore`)).statusCode).toBe(200);
    expect((await req("GET", `/essays/${f.id}/pages/0`)).statusCode).toBe(200);
    // Birorta varaq yuklanmagan bo'sh yozuv korzinkani to'ldirmaydi
    const blank = (await req("POST", "/admin/essay-entry", { userId: studentId, prompt: PROMPT })).json();
    expect((await req("DELETE", `/admin/essay-entry/${blank.id}`)).json()).toEqual({ ok: true, trashed: false });

    // O'quvchining o'z essesi bu yo'l bilan o'zgartirilmaydi
    const own = await prisma.essay.create({ data: { userId: studentId, mode: "AI", prompt: PROMPT, text: TEXT, status: "DRAFT" } });
    expect((await req("POST", `/admin/essay-entry/${own.id}/check`)).statusCode).toBe(404);
    expect((await req("DELETE", `/admin/essay-entry/${own.id}`)).statusCode).toBe(404);
    // O'quvchi bo'lmagan foydalanuvchiga kiritilmaydi
    const owner = await prisma.user.findUniqueOrThrow({ where: { telegramId: BigInt(TG.owner) } });
    expect((await req("POST", "/admin/essay-entry", { userId: owner.id, prompt: PROMPT })).statusCode).toBe(404);
    await aiQ.obliterate({ force: true });
  });

  it("guruh essesi: bitta mavzu, har o'quvchining varog'i, AI faqat bosilganda", async () => {
    await aiQ.obliterate({ force: true });
    const g = await prisma.group.create({ data: { name: "E2E A+" } });
    await prisma.studentProfile.update({ where: { userId: studentId }, data: { groupId: g.id } });
    const B = (await login(app, TG.helper, "Bobur")).headers;
    const helperId = (await prisma.user.findUniqueOrThrow({ where: { telegramId: BigInt(TG.helper) } })).id;
    await prisma.studentProfile.update({ where: { userId: helperId }, data: { groupId: g.id } });
    try {
      expect((await req("GET", "/admin/essay-batches/groups")).json()).toEqual(expect.arrayContaining([{ id: g.id, name: "E2E A+", students: 2 }]));
      expect((await req("POST", "/admin/essay-batches", { groupId: g.id, prompt: "qisqa" })).statusCode).toBe(400);
      const { id } = (await req("POST", "/admin/essay-batches", { groupId: g.id, prompt: PROMPT })).json();
      let d = (await req("GET", `/admin/essay-batches/${id}`)).json();
      expect(d).toMatchObject({ groupName: "E2E A+", prompt: PROMPT, withPages: 0, aiEnabled: true });
      expect(d.rows.map((r: { name: string; essay: unknown }) => [r.name, r.essay])).toEqual([
        ["Bobur", null],
        ["Zuhra", null],
      ]);

      const page2 = (batchId: string, userId: string) =>
        app.inject({
          method: "POST",
          url: `/api/admin/essay-batches/${batchId}/students/${userId}/pages`,
          headers: { ...H, "content-type": "image/jpeg" },
          payload: JPEG,
        });
      const page = (userId: string) =>
        app.inject({
          method: "POST",
          url: `/api/admin/essay-batches/${id}/students/${userId}/pages`,
          headers: { ...H, "content-type": "image/jpeg" },
          payload: JPEG,
        });
      // Bir vaqtda ikki varoq: bitta esse
      const [a, b] = await Promise.all([page(studentId), page(studentId)]);
      expect([a.statusCode, b.statusCode]).toEqual([201, 201]);
      expect(await prisma.essay.count({ where: { batchId: id } })).toBe(1);
      expect((await page(helperId)).statusCode).toBe(201);
      // Guruhda yo'q o'quvchi
      const owner = await prisma.user.findUniqueOrThrow({ where: { telegramId: BigInt(TG.owner) } });
      expect((await page(owner.id)).statusCode).toBe(404);
      // Varoq yuklash AI'ni o'zi ishga tushirmaydi; varoqli guruhni o'chirib bo'lmaydi
      expect((await aiQ.getJobs(["waiting", "delayed"])).length).toBe(0);
      expect((await req("DELETE", `/admin/essay-batches/${id}`)).statusCode).toBe(409);

      // Mavzu o'zgarsa tekshirilmagan esselar ham yangilanadi
      const NEW = "Ona tilining jamiyatdagi o'rni haqida fikringiz";
      expect((await req("PUT", `/admin/essay-batches/${id}/prompt`, { prompt: NEW })).statusCode).toBe(200);
      expect((await prisma.essay.findMany({ where: { batchId: id } })).every((e) => e.prompt === NEW)).toBe(true);

      // Bittasini ustoz o'zi baholaydi: «AI'ga yuborish» uni olmaydi
      const bobur = await prisma.essay.findUniqueOrThrow({ where: { batchId_userId: { batchId: id, userId: helperId } } });
      const criteria = ESSAY_RUBRIC.map((c) => ({ key: c.key, score: 2 }));
      const notifyQ = new Queue<NotifyJob>(NOTIFY_QUEUE, { prefix: "onatili-e2e", connection: redisConnection(process.env.REDIS_URL!) });
      const notices = async () => (await notifyQ.getJobs(["waiting", "delayed", "prioritized"])).filter((j) => j.data.chatId === String(TG.helper)).length;
      const before = await notices();
      expect((await req("POST", `/admin/hw-essays/${bobur.id}/review`, { criteria })).statusCode).toBe(200);
      // E'lon qilinmaguncha: o'quvchi ko'rmaydi, xabar ketmaydi
      const mine = async () => (await req("GET", "/essays", undefined, B)).json().map((x: { id: string }) => x.id);
      expect(await mine()).not.toContain(bobur.id);
      expect((await req("GET", `/essays/${bobur.id}`, undefined, B)).statusCode).toBe(404);
      expect(await notices()).toBe(before);
      // E'lon: baholangani ko'rinadi va xabar boradi; ikkinchi marta bosib bo'lmaydi; o'quvchi e'lon qila olmaydi
      expect((await req("POST", `/admin/essay-batches/${id}/publish`, undefined, S)).statusCode).toBe(403);
      expect((await req("POST", `/admin/essay-batches/${id}/publish`)).json()).toEqual({ sent: 1, noBot: 0, ungraded: 1 });
      expect((await req("POST", `/admin/essay-batches/${id}/publish`)).statusCode).toBe(409);
      expect(await mine()).toContain(bobur.id);
      expect(await notices()).toBe(before + 1);
      expect((await req("GET", `/admin/essay-batches/${id}`)).json().publishedAt).not.toBeNull();
      await notifyQ.close();
      // AI hisobi to'xtagan esse sababi bilan sanaladi («yuboriladigan esse yo'q» emas)
      const zuhra = await prisma.essay.findUniqueOrThrow({ where: { batchId_userId: { batchId: id, userId: studentId } } });
      await prisma.essay.update({ where: { id: zuhra.id }, data: { status: "AI_FAILED", error: ESSAY_AI_PAUSED, aiError: `${PAUSE_MARK}402` } });
      expect((await req("POST", `/admin/essay-batches/${id}/check`)).json()).toEqual({ queued: 0, paused: 1, failed: 0 });
      await prisma.essay.update({ where: { id: zuhra.id }, data: { status: "DRAFT", error: null, aiError: null } });
      expect((await req("POST", `/admin/essay-batches/${id}/check`)).json()).toEqual({ queued: 1, paused: 0, failed: 0 });
      expect((await req("POST", `/admin/essay-batches/${id}/check`)).json()).toEqual({ queued: 0, paused: 0, failed: 0 });
      d = (await req("GET", `/admin/essay-batches/${id}`)).json();
      expect(d).toMatchObject({ withPages: 2, teacherGraded: 1 });
      expect(d.rows.find((r: { name: string }) => r.name === "Zuhra").essay).toMatchObject({ status: "AI_CHECKING", pages: 2 });
      expect(d.rows[0]).toHaveProperty("phone4");
      // Ustoz baholagan essening mavzusi keyin o'zgarmaydi: baho qaysi mavzu bo'yicha qo'yilgani saqlanadi
      expect((await req("PUT", `/admin/essay-batches/${id}/prompt`, { prompt: `${NEW}!` })).statusCode).toBe(200);
      expect((await prisma.essay.findUniqueOrThrow({ where: { id: bobur.id } })).prompt).toBe(NEW);
      // Ustoz kiritgan esse botdagi esse statistikasiga va o'quvchi faolligiga kirmaydi
      expect((await req("GET", "/admin/essay-log/stats?days=0")).json().totals.essays).toBe(
        await prisma.essay.count({ where: { status: { not: "DRAFT" }, enteredById: null } }),
      );
      // Ro'yxatda; guruhdan chiqqan o'quvchi ham sanaladi
      expect((await req("GET", "/admin/essay-batches")).json().find((x: { id: string }) => x.id === id)).toMatchObject({ students: 2, withPages: 2 });
      await prisma.studentProfile.update({ where: { userId: helperId }, data: { groupId: null } });
      expect((await req("GET", "/admin/essay-batches")).json().find((x: { id: string }) => x.id === id)).toMatchObject({ students: 2, withPages: 2 });
      // Ruxsat: o'quvchi kira olmaydi
      expect((await req("GET", "/admin/essay-batches", undefined, S)).statusCode).toBe(403);

      // Esselari korzinkadagi guruh essesi ham korzinkaga o'tadi: avval u, keyin esse tiklanadi
      const trashedBatch = (await req("POST", "/admin/essay-batches", { groupId: g.id, prompt: PROMPT })).json();
      expect((await page2(trashedBatch.id, studentId)).statusCode).toBe(201);
      const te = await prisma.essay.findUniqueOrThrow({ where: { batchId_userId: { batchId: trashedBatch.id, userId: studentId } } });
      expect((await req("POST", `/admin/hw-essays/${te.id}/review`, { criteria })).statusCode).toBe(200);
      expect((await req("DELETE", `/admin/essay-entry/${te.id}`)).json()).toMatchObject({ trashed: true });
      expect((await req("DELETE", `/admin/essay-batches/${trashedBatch.id}`)).statusCode).toBe(200);
      const inTrash = async (entityId: string) => (await prisma.trashItem.findFirstOrThrow({ where: { entityId } })).id;
      const early = await req("POST", `/admin/trash/${await inTrash(te.id)}/restore`);
      expect(early.statusCode).toBe(409);
      expect(early.json().message).toMatch(/Avval oʻshani tiklang/);
      expect((await req("POST", `/admin/trash/${await inTrash(trashedBatch.id)}/restore`)).statusCode).toBe(200);
      expect((await req("POST", `/admin/trash/${await inTrash(te.id)}/restore`)).statusCode).toBe(200);
      expect(await prisma.essay.count({ where: { id: te.id, batchId: trashedBatch.id } })).toBe(1);

      // Bo'sh guruh essesini o'chirsa bo'ladi
      const empty = (await req("POST", "/admin/essay-batches", { groupId: g.id, prompt: PROMPT })).json();
      expect((await req("DELETE", `/admin/essay-batches/${empty.id}`)).json()).toEqual({ ok: true });
    } finally {
      await prisma.essayBatch.deleteMany({ where: { groupId: g.id } });
      await prisma.group.delete({ where: { id: g.id } });
      await aiQ.obliterate({ force: true });
    }
  });
});
