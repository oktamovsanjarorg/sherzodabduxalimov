import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { processVoice } from "../src/voice/voice-runner";
import { OWNER, createApp, login, parentTgId } from "./helpers";

const prisma = new PrismaClient();
const TG = { owner: 900777001, s: 900777002 };
const TAG = "E2E-haqiqat";
const MEDIA = "/tmp/onatili-e2e-teacher-truth";

async function cleanup() {
  await prisma.essayBatch.deleteMany({ where: { groupName: TAG } });
  await prisma.course.deleteMany({ where: { title: TAG } });
  await prisma.test.deleteMany({ where: { title: TAG } });
  await prisma.question.deleteMany({ where: { text: TAG } });
  await prisma.user.deleteMany({ where: { telegramId: { in: [...Object.values(TG).map(BigInt), parentTgId(TG.s)] } } });
  await prisma.group.deleteMany({ where: { name: { startsWith: TAG } } });
}

describe("Ustoz ko'radigan narsa haqiqatga mos: ovoz, davomat, faollik, statistika (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  let s: Awaited<ReturnType<typeof login>>;
  let sid = "";
  const req = (method: "GET" | "POST" | "PUT", url: string, payload?: object, headers = H) => app.inject({ method, url: `/api${url}`, headers, payload });
  const group = async (n: string) => (await req("POST", "/admin/groups", { name: `${TAG} ${n}` })).json().id as string;

  beforeAll(async () => {
    await cleanup();
    app = await createApp();
    H = (await login(app, TG.owner, "Ega", OWNER)).headers;
    s = await login(app, TG.s, "Ali");
    sid = (await prisma.studentProfile.findUniqueOrThrow({ where: { userId: s.userId } })).id;
  });
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
    await app?.close();
  });

  it("guruh essesi e'lon qilinmaguncha ovozli izoh o'quvchiga ketmaydi va ochilmaydi", async () => {
    const batch = await prisma.essayBatch.create({ data: { groupName: TAG, prompt: "Vatan" } });
    const essay = await prisma.essay.create({
      data: { userId: s.userId, prompt: "Vatan", batchId: batch.id, enteredById: s.userId, status: "REVIEWED", mode: "TEACHER", imageUrls: ["essays/x/1.jpg"] },
    });
    await prisma.essayReview.create({ data: { essayId: essay.id, source: "TEACHER", criteria: [], totalScore: 9 } });
    const v = await prisma.voiceNote.create({ data: { essayId: essay.id, originalPath: "voice/x", status: "READY" } });
    mkdirSync(join(MEDIA, "voice"), { recursive: true });
    writeFileSync(join(MEDIA, "voice", `${v.id}.ogg`), "ogg");
    const sent: string[] = [];
    const run = () => processVoice(prisma, MEDIA, v.id, (chat) => (sent.push(String(chat)), Promise.resolve({ ok: true, status: 200 })));
    await run();
    expect(sent).toEqual([]);
    expect((await req("GET", `/voice/${v.id}`, undefined, s.headers)).statusCode).toBe(403);
    expect((await req("POST", `/admin/essay-batches/${batch.id}/publish`)).statusCode).toBe(200);
    await run();
    expect(sent).toEqual([String(TG.s)]);
    expect((await prisma.voiceNote.findUniqueOrThrow({ where: { id: v.id } })).sentAt).not.toBeNull();
  });

  it("guruhi almashgan o'quvchining eski kuni yangi guruhda ham ko'rinadi: «kelmadi» ustidan «keldi» yozilmaydi", async () => {
    const [a, b] = [await group("A"), await group("B")];
    await req("POST", `/admin/groups/${a}/students`, { studentIds: [sid] });
    await prisma.attendance.create({ data: { studentId: sid, groupId: a, date: new Date("2026-12-15T00:00:00Z"), status: "ABSENT" } });
    await req("POST", `/admin/groups/${b}/students`, { studentIds: [sid] });
    const day = (await req("GET", `/admin/groups/${b}/attendance?date=2026-12-15`)).json();
    expect(day.rows.map((r: { status: string | null }) => r.status)).toEqual(["ABSENT"]);
  });

  it("ko'rish rejimida ochilgan dars o'quvchi faolligi bo'lib yozilmaydi", async () => {
    const course = await prisma.course.create({ data: { title: TAG, isPublished: true, order: 998 } });
    const topic = await prisma.topic.create({ data: { courseId: course.id, title: TAG, order: 1 } });
    const lesson = await prisma.lesson.create({ data: { topicId: topic.id, title: TAG, order: 1, isPublished: true, isFree: true } });
    const seen = () => prisma.lessonProgress.count({ where: { userId: s.userId, lessonId: lesson.id } });
    const token = (await req("POST", "/admin/view-as", { userId: s.userId })).json().token;
    expect((await req("GET", `/lessons/${lesson.id}`, undefined, { authorization: `Bearer ${token}` })).statusCode).toBe(200);
    expect(await seen()).toBe(0);
    await req("GET", `/lessons/${lesson.id}`, undefined, s.headers);
    expect(await seen()).toBe(1);
  });

  it("«Boshlash» ikki marta bosilsa bitta urinish ochiladi", async () => {
    const options = [
      { text: "bir", isCorrect: true },
      { text: "ikki", isCorrect: false },
    ];
    const q = (await req("POST", "/admin/questions", { type: "SINGLE", text: TAG, options })).json();
    const test = { type: "MOCK", title: TAG, shuffle: false, isFree: true, isPublished: true, questions: [{ questionId: q.id, points: 1 }] };
    for (let i = 0; i < 5; i++) {
      const { id } = (await req("POST", "/admin/tests", test)).json();
      const both = await Promise.all([0, 1].map(() => req("POST", `/tests/${id}/attempts`, undefined, s.headers)));
      expect(new Set(both.map((r) => r.json().id)).size).toBe(1);
      expect(await prisma.attempt.count({ where: { testId: id, userId: s.userId } })).toBe(1);
    }
  });

  it("o'qishni tugatgan o'quvchi «E'tibor kerak» ro'yxatida turmaydi", async () => {
    const old = new Date(Date.now() - 40 * 86_400_000);
    await prisma.lessonProgress.deleteMany({ where: { userId: s.userId } });
    await prisma.attempt.deleteMany({ where: { userId: s.userId } });
    await prisma.essay.deleteMany({ where: { userId: s.userId } });
    await prisma.user.update({ where: { id: s.userId }, data: { createdAt: old } });
    await prisma.studentProfile.update({ where: { id: sid }, data: { groupId: null } });
    const listed = async () => (await req("GET", "/admin/stats")).json().attention.some((a: { userId: string }) => a.userId === s.userId);
    expect(await listed()).toBe(true);
    await prisma.studentProfile.update({ where: { id: sid }, data: { finishedAt: new Date() } });
    expect(await listed()).toBe(false);
  });
});
