import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import type { ExternalNoticePart } from "@onatili/shared";
import { Queue } from "bullmq";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { redisConnection } from "../src/media/queue";
import { NOTIFY_QUEUE, type NotifyJob } from "../src/notify/notify.service";
import { OWNER, createApp, login, parentTgId } from "./helpers";

const prisma = new PrismaClient();
const TG = { owner: 900001801, a: 900001802, b: 900001803 };
const CODE = "E2ENOTICE";
const queue = new Queue<NotifyJob>(NOTIFY_QUEUE, { prefix: "onatili-e2e", connection: redisConnection(process.env.REDIS_URL ?? "redis://localhost:6381") });

async function cleanup() {
  await prisma.externalTest.deleteMany({ where: { code: CODE } });
  const tg = Object.values(TG).map(BigInt);
  await prisma.user.deleteMany({ where: { telegramId: { in: [...tg, ...Object.values(TG).map(parentTgId)] } } });
}

describe("Sinov natijasi ikki qismda yuboriladi (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  let A: Record<string, string>;
  let testId: string;
  const ids: Record<"a" | "b", string> = { a: "", b: "" };
  const req = (method: "GET" | "POST", url: string, payload?: object, headers = H) => app.inject({ method, url: `/api${url}`, headers, payload });
  const send = (part: ExternalNoticePart) => req("POST", `/admin/external-tests/${testId}/notify`, { part });
  const grade = (id: string, score: number) => req("POST", `/admin/external-tests/${testId}/essays`, { items: [{ resultId: id, score }] });
  const texts = async () => (await queue.getJobs(["waiting", "delayed"])).map((j) => j.data.text);

  beforeAll(async () => {
    await cleanup();
    app = await createApp();
    H = (await login(app, TG.owner, "Ega", OWNER)).headers;
    const a = await login(app, TG.a, "Aziza");
    const b = await login(app, TG.b, "Bobur");
    A = a.headers;
    testId = (
      await prisma.externalTest.create({
        data: { source: "CSV", code: CODE, title: "6-mock", questionCount: 2, rasch: { calibrated: false, n: 2, items: [] } },
      })
    ).id;
    for (const [k, u] of [
      ["a", a],
      ["b", b],
    ] as const) {
      const sp = await prisma.studentProfile.findUniqueOrThrow({ where: { userId: u.userId } });
      const base = { correct: 1, wrong: 1, blank: 0, score: 1, maxScore: 2, percent: 50, answers: "cw", testScore: 60, scaledScore: 60, grade: "B+" };
      ids[k] = (await prisma.externalResult.create({ data: { ...base, testId, key: `name:${k}`, name: k, studentId: sp.id } })).id;
    }
    await queue.obliterate({ force: true });
  });
  afterAll(async () => {
    await cleanup();
    await queue.close();
    await prisma.$disconnect();
    await app?.close();
  });

  it("yozma ish tekshirilmagan: test qismi yuboriladi, ikki marta bosilsa ham xabar bitta", async () => {
    expect((await send("ESSAY")).statusCode).toBe(400);
    const both = (await Promise.all([send("TEST"), send("TEST")])).map((r) => r.json());
    // login() har o'quvchiga tasdiqlangan ota-ona ham qo'shadi
    expect(both.reduce((n, r) => n + r.students, 0)).toBe(2);
    expect(both.reduce((n, r) => n + r.parents, 0)).toBe(2);
    const sent = await texts();
    expect(sent).toHaveLength(4);
    for (const t of sent) expect(t).toMatch(/test qismi/i);
    expect((await send("TEST")).json()).toEqual({ students: 0, parents: 0, already: true });
    expect(await texts()).toHaveLength(4);
    expect((await req("GET", `/me/external/${ids.a}`, undefined, A)).json()).toMatchObject({ testScore: 60, scaledScore: 60, grade: null, testOnly: true });
  });

  it("yozma ish bali umumiy natija yuborilgunga qadar o'quvchiga ko'rinmaydi; har kimga baholangach bir marta boradi", async () => {
    await queue.obliterate({ force: true });
    expect((await grade(ids.a, 17.5)).statusCode).toBe(200);
    expect((await req("GET", `/me/external/${ids.a}`, undefined, A)).json()).toMatchObject({ essayScore: null, scaledScore: 60, grade: null, testOnly: true });
    expect((await req("GET", "/me/external", undefined, A)).json()).toMatchObject([{ scaledScore: 60, grade: null, testOnly: true }]);
    expect((await req("GET", `/admin/external-tests/${testId}`)).json()).toMatchObject({
      audience: { students: 0, parents: 0 },
      essayAudience: { students: 1, parents: 1 },
      essayPublishedAt: null,
    });

    expect((await send("ESSAY")).json()).toEqual({ students: 1, parents: 1, already: false });
    for (const t of await texts()) {
      expect(t).toMatch(/umumiy natija/i);
      expect(t).not.toMatch(/17|61|75/);
    }
    expect((await req("GET", `/me/external/${ids.a}`, undefined, A)).json()).toMatchObject({ essayScore: 17.5, scaledScore: 61, testOnly: false });
    expect((await send("ESSAY")).json()).toMatchObject({ already: true });

    // Keyin baholangan o'quvchi: faqat unga boradi
    await grade(ids.b, 20);
    expect((await send("ESSAY")).json()).toEqual({ students: 1, parents: 1, already: false });
    expect(await texts()).toHaveLength(4);
  });

  it("avval umumiy natija yuborilsa test qismi haqida alohida xabar bormaydi", async () => {
    await prisma.externalTest.update({ where: { id: testId }, data: { publishedAt: null, essayPublishedAt: null } });
    await prisma.externalResult.updateMany({ where: { testId }, data: { notifiedAt: null, essayNotifiedAt: null } });
    expect((await send("ESSAY")).json()).toMatchObject({ students: 2, parents: 2 });
    expect((await req("GET", `/admin/external-tests/${testId}`)).json()).toMatchObject({ audience: { students: 0, parents: 0 } });
    expect((await send("TEST")).json()).toEqual({ students: 0, parents: 0, already: true });
  });
});
