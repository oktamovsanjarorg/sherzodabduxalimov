import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import type { Permission } from "@onatili/shared";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AttemptsService } from "../src/tests/attempts.service";
import { OWNER, createApp, login } from "./helpers";

const prisma = new PrismaClient();
const TG = { owner: 900003201, staff: 900003202, student: 900003203 };
const ALL = Object.values(TG).map(BigInt);
const P = "e2e-qoldiq";
const MEDIA = process.env.E2E_MEDIA_DIR ?? "/tmp/onatili-e2e-media";
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(300, 7)]);

async function cleanup() {
  await prisma.user.deleteMany({ where: { telegramId: { in: ALL } } });
  await prisma.test.deleteMany({ where: { id: { startsWith: P } } });
  await prisma.question.deleteMany({ where: { id: { startsWith: P } } });
}

/** 29.12 tekshiruvining qoldiqlari: muddati o'tgan urinish, o'chirilgan qoralama esse, yordamchi ruxsatlari */
describe("urinish, esse va ruxsat qoldiqlari (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  let A: Record<string, string>;
  let S: Record<string, string>;
  let studentUserId = "";
  let ownerUserId = "";
  const req = (method: "GET" | "POST" | "PUT" | "DELETE", url: string, headers: Record<string, string>, payload?: object) =>
    app.inject({ method, url: `/api${url}`, headers, payload });
  const staffWith = (permissions: Permission[]) => prisma.user.update({ where: { telegramId: BigInt(TG.staff) }, data: { role: "ASSISTANT", permissions } });
  const draft = async () => {
    const made = await req("POST", "/essays", S, { mode: "TEACHER", prompt: "Kitob - bilim manbai" });
    expect(`${made.statusCode} ${made.body}`).toMatch(/^20/);
    const e = made.json();
    for (let i = 0; i < 2; i++)
      await app.inject({ method: "POST", url: `/api/essays/${e.id}/pages`, headers: { ...S, "content-type": "image/jpeg" }, payload: JPEG });
    return prisma.essay.findUniqueOrThrow({ where: { id: e.id } });
  };

  beforeAll(async () => {
    await cleanup();
    app = await createApp();
    const o = await login(app, TG.owner, "Ega", OWNER);
    H = o.headers;
    ownerUserId = o.userId;
    await login(app, TG.staff, "Yordamchi");
    await staffWith(["STUDENTS"]);
    A = (await login(app, TG.staff, "Yordamchi")).headers;
    const s = await login(app, TG.student, "Qoldiqbek");
    S = s.headers;
    studentUserId = s.userId;
    // Xodim sinab ko'rayotgandek emas, oddiy o'quvchi: ustoz tekshiruvi yoqilgan bo'lishi shart
    await req("PUT", "/admin/billing-settings", H, { number: "8600123456789012", holder: "Test Egasi" });
    await req("PUT", "/admin/essay-settings", H, { priceUzs: 20_000 });
    await prisma.question.create({
      data: {
        id: `${P}-q`,
        type: "SINGLE",
        text: "Savol",
        options: {
          create: [
            { id: `${P}-ok`, text: "A", isCorrect: true, order: 1 },
            { id: `${P}-no`, text: "B", order: 2 },
          ],
        },
      },
    });
    await prisma.test.create({
      data: {
        id: `${P}-test`,
        type: "MOCK",
        title: "Muddatli",
        isFree: true,
        isPublished: true,
        timeLimitSec: 600,
        questions: { create: [{ questionId: `${P}-q`, order: 1, points: 2 }] },
      },
    });
  });
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
    await app?.close();
  });

  it("muddati o'tgan urinish o'quvchi qaytmasa ham belgilangan javoblari bilan yakunlanadi", async () => {
    const a = (await req("POST", `/tests/${P}-test/attempts`, S)).json();
    expect((await req("PUT", `/attempts/${a.id}/answers/${P}-q`, S, { optionIds: [`${P}-ok`] })).statusCode).toBe(200);
    const attempts = app.get(AttemptsService);
    await attempts.expireOverdue();
    expect((await prisma.attempt.findUniqueOrThrow({ where: { id: a.id } })).status).toBe("IN_PROGRESS");
    const deadlineAt = new Date(Date.now() - 3600_000);
    await prisma.attempt.update({ where: { id: a.id }, data: { deadlineAt } });
    await attempts.expireOverdue();
    expect(await prisma.attempt.findUniqueOrThrow({ where: { id: a.id } })).toMatchObject({ status: "EXPIRED", score: 2, finishedAt: deadlineAt });
  });

  it("o'quvchi o'chirgan qoralama esse varaqlari va ovozi bilan Korzinkaga tushadi va tiklanadi", async () => {
    const e = await draft();
    const voice = `voice/${P}-v.orig.webm`;
    await mkdir(join(MEDIA, "voice"), { recursive: true });
    await writeFile(join(MEDIA, voice), JPEG);
    await prisma.voiceNote.create({ data: { essayId: e.id, originalPath: voice, createdById: ownerUserId } });
    expect((await req("DELETE", `/essays/${e.id}`, S)).statusCode).toBe(200);
    for (const file of [...e.imageUrls, voice]) expect(existsSync(join(MEDIA, file))).toBe(true);
    const item = (await req("GET", "/admin/trash", H)).json().find((x: { kind: string; title: string }) => x.kind === "ESSAY" && x.title.includes("Qoldiqbek"));
    expect(item).toBeDefined();
    expect((await req("POST", `/admin/trash/${item.id}/restore`, H)).statusCode).toBe(200);
    expect(await prisma.essay.findUniqueOrThrow({ where: { id: e.id }, include: { voice: true } })).toMatchObject({
      imageUrls: e.imageUrls,
      voice: { originalPath: voice },
    });
    await prisma.essay.delete({ where: { id: e.id } });
  });

  it("qoralamadan olib tashlangan varaq fayli diskda qoladi", async () => {
    const e = await draft();
    expect((await req("DELETE", `/essays/${e.id}/pages/0`, S)).statusCode).toBe(200);
    expect(existsSync(join(MEDIA, e.imageUrls[0]!))).toBe(true);
    await prisma.essay.delete({ where: { id: e.id } });
  });

  it("«Esselar» ruxsati yo'q xodim varaqni manzili bilan ocholmaydi", async () => {
    const e = await draft();
    expect((await req("GET", `/essays/${e.id}/pages/0`, A)).statusCode).toBe(403);
    expect((await req("GET", `/essays/${e.id}/pages/0`, S)).statusCode).toBe(200);
    await staffWith(["ESSAYS"]);
    expect((await req("GET", `/essays/${e.id}/pages/0`, A)).statusCode).toBe(200);
    expect((await req("GET", `/essays/${e.id}/pages/0`, H)).statusCode).toBe(200);
    await prisma.essay.delete({ where: { id: e.id } });
  });

  it("«Oʻquvchi kirishi» ruxsati bor yordamchi ham egani bloklay olmaydi", async () => {
    await staffWith(["STUDENTS", "STUDENT_ACCESS"]);
    const profile = await prisma.studentProfile.upsert({
      where: { userId: ownerUserId },
      update: {},
      create: { userId: ownerUserId, parentLinkCode: `${P}-kod` },
    });
    expect((await req("POST", `/admin/students/${profile.id}/block`, A, { blocked: true })).statusCode).toBe(403);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: ownerUserId } })).isBlocked).toBe(false);
    const student = await prisma.studentProfile.findUniqueOrThrow({ where: { userId: studentUserId } });
    expect((await req("POST", `/admin/students/${student.id}/block`, A, { blocked: true })).statusCode).toBe(200);
  });
});
