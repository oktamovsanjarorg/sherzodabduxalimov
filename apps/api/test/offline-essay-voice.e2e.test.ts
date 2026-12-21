import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { ESSAY_RUBRIC } from "@onatili/shared";
import { Queue } from "bullmq";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { redisConnection } from "../src/media/queue";
import { VOICE_QUEUE } from "../src/voice/queue";
import { processVoice } from "../src/voice/voice-runner";
import { OWNER, createApp, login, parentTgId } from "./helpers";

const prisma = new PrismaClient();
const TG = { owner: 900001401, student: 900001402, other: 900001403 };
const CODE = "E2E-OFFLINE-VOICE";
const MEDIA = process.env.E2E_MEDIA_DIR ?? "/tmp/onatili-e2e-media";
const voiceQ = new Queue(VOICE_QUEUE, { prefix: "onatili-e2e", connection: redisConnection(process.env.REDIS_URL ?? "redis://localhost:6381") });
const audio = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(4000, 3)]); // webm sarlavhasi + ma'lumot
const bands = (v: number) => Object.fromEntries(ESSAY_RUBRIC.map((c) => [c.key, v]));

async function cleanup() {
  await prisma.externalTest.deleteMany({ where: { code: CODE } });
  await prisma.user.deleteMany({ where: { telegramId: { in: [...Object.values(TG).map(BigInt), parentTgId(TG.student), parentTgId(TG.other)] } } });
}

describe("Offline test essesi: ustozning ovozli izohi (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  let S: Record<string, string>;
  let O: Record<string, string>;
  let testId = "";
  let resultId = "";
  const req = (method: "GET" | "POST", url: string, payload?: object, headers = H) => app.inject({ method, url: `/api${url}`, headers, payload });
  const up = (body: Buffer, type = "audio/webm") =>
    app.inject({ method: "POST", url: `/api/admin/offline-essays/${resultId}/voice`, headers: { ...H, "content-type": type }, payload: body });

  beforeAll(async () => {
    await cleanup();
    await voiceQ.obliterate({ force: true });
    app = await createApp();
    H = (await login(app, TG.owner, "Ega", OWNER)).headers;
    const s = await login(app, TG.student, "Ovozbek");
    S = s.headers;
    O = (await login(app, TG.other, "Begona")).headers;
    const sp = await prisma.studentProfile.findUniqueOrThrow({ where: { userId: s.userId } });
    testId = (await prisma.externalTest.create({ data: { source: "CSV", code: CODE, title: "E2E Ovoz", questionCount: 40 } })).id;
    resultId = (
      await prisma.externalResult.create({
        data: {
          testId,
          key: "name:ovoz",
          name: "Ovozbek",
          studentId: sp.id,
          correct: 30,
          wrong: 10,
          blank: 0,
          score: 30,
          maxScore: 40,
          percent: 75,
          answers: "c",
          testScore: 60,
        },
      })
    ).id;
  });
  afterAll(async () => {
    await cleanup();
    await voiceQ.close();
    await prisma.$disconnect();
    await app?.close();
  });

  it("faqat baholangandan keyin; e'londan oldin o'quvchiga yuborilmaydi va ko'rinmaydi, e'londa yuboriladi", async () => {
    expect((await up(audio)).statusCode).toBe(409); // avval baholash kerak
    expect((await req("POST", `/admin/offline-essays/${resultId}/confirm`, { scores: bands(1) })).statusCode).toBe(200);
    expect((await up(audio, "image/png")).statusCode).toBe(400);
    const v = await up(audio);
    expect(v.statusCode).toBe(201);
    const vid = v.json().id as string;
    expect((await req("GET", `/admin/offline-essays/${resultId}`)).json()).toMatchObject({ voice: { id: vid, status: "PROCESSING" }, published: false });
    // E'lon qilinmagan: o'quvchi tinglay olmaydi
    expect((await req("GET", `/voice/${vid}`, undefined, S)).statusCode).toBe(403);

    // O'girilgan deb turadi (ffmpeg testda ishlatilmaydi): runner faqat yuborish qismini bajaradi
    await mkdir(join(MEDIA, "voice"), { recursive: true });
    await writeFile(join(MEDIA, "voice", `${vid}.ogg`), audio);
    await prisma.voiceNote.update({ where: { id: vid }, data: { status: "READY", oggPath: `voice/${vid}.ogg`, m4aPath: `voice/${vid}.ogg`, durationSec: 5 } });
    const sent: bigint[] = [];
    const send = async (chatId: bigint) => (sent.push(chatId), { ok: true, status: 200 });
    await processVoice(prisma, MEDIA, vid, send);
    expect(sent).toEqual([]);
    expect((await prisma.voiceNote.findUniqueOrThrow({ where: { id: vid } })).sentAt).toBeNull();

    // Test qismi yuborilsa ovozli izoh hali bormaydi va ko'rinmaydi: u yozma ishga tegishli
    await voiceQ.obliterate({ force: true });
    expect((await req("POST", `/admin/external-tests/${testId}/notify`, { part: "TEST" })).statusCode).toBe(200);
    expect(await voiceQ.getJobs(["waiting", "delayed"])).toHaveLength(0);
    await processVoice(prisma, MEDIA, vid, send);
    expect(sent).toEqual([]);
    expect((await req("GET", `/voice/${vid}`, undefined, S)).statusCode).toBe(403);

    // Umumiy natija: hali yuborilmagan ovoz navbatga qo'yiladi
    expect((await req("POST", `/admin/external-tests/${testId}/notify`, { part: "ESSAY" })).statusCode).toBe(200);
    expect((await voiceQ.getJobs(["waiting", "delayed"])).map((j) => j.data.voiceId)).toEqual([vid]);
    await processVoice(prisma, MEDIA, vid, send);
    expect(sent).toEqual([BigInt(TG.student)]);
    expect((await prisma.voiceNote.findUniqueOrThrow({ where: { id: vid } })).sentAt).not.toBeNull();

    // Endi o'quvchi natijasida ko'radi va tinglaydi; begona — yo'q
    expect((await req("GET", `/me/external/${resultId}`, undefined, S)).json().essayVoice).toMatchObject({ id: vid, status: "READY", durationSec: 5 });
    expect((await req("GET", `/voice/${vid}`, undefined, S)).statusCode).toBe(200);
    expect((await req("GET", `/voice/${vid}`, undefined, O)).statusCode).toBe(403);

    // Qayta yozilsa eskisi almashtiriladi
    expect((await up(audio)).statusCode).toBe(201);
    expect(await prisma.voiceNote.count({ where: { externalResultId: resultId } })).toBe(1);
  });
});
