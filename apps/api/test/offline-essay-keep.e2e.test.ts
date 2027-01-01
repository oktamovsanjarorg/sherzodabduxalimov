import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { ESSAY_RUBRIC } from "@onatili/shared";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { OWNER, createApp, login, parentTgId } from "./helpers";

const prisma = new PrismaClient();
const TG = { owner: 900007201, student: 900007202 };
const CODE = "E2E-QOGOZ-ESSE";
const MEDIA = process.env.E2E_MEDIA_DIR ?? "/tmp/onatili-e2e-media";
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(300, 7)]);
const scores = Object.fromEntries(ESSAY_RUBRIC.map((c) => [c.key, 1]));
const cleanup = async () => {
  await prisma.externalTest.deleteMany({ where: { code: CODE } });
  await prisma.user.deleteMany({ where: { telegramId: { in: [...Object.values(TG).map(BigInt), parentTgId(TG.student)] } } });
};

/** Qog'oz sinov essesi: baholangach varaq o'zgarsa, eski baho va rasm jurnalda qoladi */
describe("qog'oz esse: eski baho izsiz ketmaydi (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  let S: Record<string, string>;
  let studentId = "";
  const req = (method: "GET" | "POST" | "PUT" | "DELETE", url: string, payload?: object, headers = H) =>
    app.inject({ method, url: `/api${url}`, headers, payload });
  const send = (url: string, headers: Record<string, string>) =>
    app.inject({ method: "POST", url: `/api${url}`, headers: { ...headers, "content-type": "image/jpeg" }, payload: JPEG });
  beforeAll(async () => {
    await cleanup();
    app = await createApp();
    H = (await login(app, TG.owner, "Ega", OWNER)).headers;
    const s = await login(app, TG.student, "Zzpullik");
    S = s.headers;
    studentId = s.userId;
  });
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
    await app?.close();
  });

  it("qog'oz sinov essesiga baholangach varaq qo'shilsa, ustozning bandlari va izohi izsiz yo'qolmaydi", async () => {
    const t = await prisma.externalTest.create({
      data: { source: "CSV", code: CODE, title: "ZZ", questionCount: 40, publishedAt: new Date(), essayPublishedAt: new Date() },
    });
    const sp = await prisma.studentProfile.findUniqueOrThrow({ where: { userId: studentId } });
    const r = await prisma.externalResult.create({
      data: {
        testId: t.id,
        key: "zz",
        name: "zz",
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
    });
    await send(`/admin/offline-essays/${r.id}/pages`, H);
    const marker = "Zz-izoh: dalil kam";
    expect((await req("POST", `/admin/offline-essays/${r.id}/confirm`, { scores, comment: marker, comments: { views: "Zz-band" } })).statusCode).toBe(200);
    const view = async () => (await req("GET", `/me/external/${r.id}`, undefined, S)).json();
    const a = await view();
    expect(a).toMatchObject({ essayScore: 12, essayComment: marker });
    expect((await send(`/admin/offline-essays/${r.id}/pages`, H)).statusCode).toBe(201);
    const b = await view();
    expect(b.essayScore).toBe(12);
    const kept = await prisma.auditLog.findFirstOrThrow({ where: { action: "external.essay.page.add" }, orderBy: { createdAt: "desc" } });
    expect(kept.meta).toMatchObject({ resultId: r.id, prev: { review: { comment: marker, total: 12 } } });
  });

  it("qog'oz sinov essesidan olib tashlangan varaq fayli diskda qoladi", async () => {
    const r = await prisma.externalResult.findFirstOrThrow({ where: { test: { code: CODE } }, include: { essay: true } });
    const f = r.essay!.imageUrls[0]!;
    expect((await req("DELETE", `/admin/offline-essays/${r.id}/pages/0`)).statusCode).toBe(200);
    expect(existsSync(join(MEDIA, f))).toBe(true);
  });
});
