import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { OWNER, createApp, login } from "./helpers";

const prisma = new PrismaClient();
const T = "E2EKeyin";
const TG = { owner: 900001550, a: 900001551, b: 900001552, c: 900001553 };

async function cleanup() {
  await prisma.trashItem.deleteMany({ where: { title: { contains: T } } });
  await prisma.externalTest.deleteMany({ where: { code: { startsWith: T } } });
  await prisma.user.deleteMany({ where: { telegramId: { in: Object.values(TG).map(BigInt) } } });
}

describe("korzinka: uzoq vaqtdan keyin ham tiklanadi (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  const req = (method: "GET" | "POST" | "DELETE", url: string) => app.inject({ method, url: `/api${url}`, headers: H });
  const restore = async (entityId: string) => {
    const t = await prisma.trashItem.findFirstOrThrow({ where: { entityId } });
    return (await req("POST", `/admin/trash/${t.id}/restore`)).statusCode;
  };
  const student = async (tg: number) => {
    const { userId } = await login(app, tg, T, undefined, { withParent: false });
    return { userId, id: (await prisma.studentProfile.findUniqueOrThrow({ where: { userId } })).id };
  };
  const exam = async (code: string, studentId: string) => {
    const t = await prisma.externalTest.create({ data: { source: "CSV", code: `${T}${code}`, title: `${T} ${code}`, questionCount: 1 } });
    const row = { key: "name:x", name: "X", correct: 1, wrong: 0, blank: 0, score: 1, maxScore: 1, percent: 100, answers: "c" };
    return { testId: t.id, resultId: (await prisma.externalResult.create({ data: { ...row, testId: t.id, studentId } })).id };
  };
  const linked = async (id: string) => (await prisma.externalResult.findUniqueOrThrow({ where: { id } })).studentId;
  const drop = async (url: string) => expect((await req("DELETE", url)).statusCode).toBe(200);

  beforeAll(async () => {
    await cleanup();
    app = await createApp();
    H = (await login(app, TG.owner, "Ega", OWNER)).headers;
  });
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
    await app?.close();
  });

  it("o'chirilgandan keyin jadvalga majburiy ustun qo'shilgan bo'lsa: baza boshlang'ich qiymati qo'yiladi", async () => {
    const s = await student(TG.a);
    const { testId, resultId } = await exam("1", s.id);
    await drop(`/admin/external-tests/${testId}`);
    await prisma.$executeRaw`UPDATE "TrashItem" SET payload = payload #- '{ExternalResult,0,outsider}' #- '{ExternalTest,0,keyEdits}' WHERE "entityId" = ${testId}`;
    expect(await restore(testId)).toBe(200);
    expect(await prisma.externalResult.findUniqueOrThrow({ where: { id: resultId } })).toMatchObject({ outsider: false, studentId: s.id });
  });

  it("o'quvchi va sinov ikkalasi korzinkada: qaysi tartibda tiklansa ham bog'lanish qoladi", async () => {
    const s = await student(TG.b);
    const first = await exam("2", s.id);
    await drop(`/admin/students/${s.id}?force=1`);
    await drop(`/admin/external-tests/${first.testId}`);
    expect([await restore(s.userId), await restore(first.testId)]).toEqual([200, 200]);
    expect(await linked(first.resultId)).toBe(s.id);

    // Sinov avval o'chirilgan: egasi hali korzinkada bo'lsa, avval uni tiklash so'raladi (bog'lanish jimgina uzilmaydi)
    await drop(`/admin/external-tests/${first.testId}`);
    await drop(`/admin/students/${s.id}?force=1`);
    expect(await restore(first.testId)).toBe(409);
    expect([await restore(s.userId), await restore(first.testId)]).toEqual([200, 200]);
    expect(await linked(first.resultId)).toBe(s.id);
  });

  it("o'quvchi butunlay o'chib ketgan bo'lsa ham sinov tiklanadi, natijasi «topilmagan» bo'ladi", async () => {
    const s = await student(TG.c);
    const { testId, resultId } = await exam("3", s.id);
    await drop(`/admin/external-tests/${testId}`);
    await prisma.user.delete({ where: { id: s.userId } });
    expect(await restore(testId)).toBe(200);
    expect(await linked(resultId)).toBeNull();
  });
});
