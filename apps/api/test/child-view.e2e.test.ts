import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp, login, parentTgId } from "./helpers";

const prisma = new PrismaClient();
const IDS = [900000901, 900000902, 900000903, 900000904, 900000905];
const ALL = [...IDS.map(BigInt), ...IDS.map(parentTgId)];
const GROUP = "E2E belgi guruhi";
const day = (n: number) => new Date(Date.parse(new Date().toISOString().slice(0, 10)) - n * 86_400_000);

async function cleanup() {
  await prisma.attendance.deleteMany({ where: { group: { name: GROUP } } });
  await prisma.user.deleteMany({ where: { telegramId: { in: ALL } } });
  await prisma.group.deleteMany({ where: { name: GROUP } });
}

describe("Ota-ona paneli: haqiqiy ma'lumotdagi holatlar (e2e)", () => {
  let app: NestFastifyApplication;
  beforeAll(async () => {
    await cleanup();
    app = await createApp();
  });
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
    await app?.close();
  });

  it("butun guruhga bir xil «1» qo'yilgan kun baho hisoblanmaydi", async () => {
    const g = await prisma.group.create({ data: { name: GROUP } });
    const sps = [];
    for (const id of IDS) {
      const s = await login(app, id, `O'quvchi${id % 10}`);
      sps.push(await prisma.studentProfile.update({ where: { userId: s.userId }, data: { groupId: g.id } }));
    }
    // 3 kun oldin: hammasiga «1» (belgi). Kecha: har xil baholar
    for (const [i, sp] of sps.entries()) {
      await prisma.attendance.create({ data: { groupId: g.id, studentId: sp.id, date: day(3), status: "PRESENT", grade: 1 } });
      await prisma.attendance.create({ data: { groupId: g.id, studentId: sp.id, date: day(1), status: "PRESENT", grade: i === 0 ? 4 : 1 + i } });
    }
    const P = (await login(app, Number(parentTgId(IDS[0]!)), "Ota")).headers;
    const d = (await app.inject({ method: "GET", url: `/api/me/children/${sps[0]!.id}`, headers: P })).json();
    expect(d.attendance.records.map((r: { grade: number | null }) => r.grade)).toEqual([4, null]);
    expect(d.attendance.month.avgGrade).toBe(4);

    // E'lon qilinmagan test: natijasiz «tekshirilmoqda»; AI tekshirgan esse — AI taxmini yorlig'i bilan
    const t = await prisma.externalTest.create({ data: { source: "CSV", code: "E2E-CV", title: "Yopiq mock", questionCount: 3 } });
    await prisma.externalResult.create({
      data: {
        testId: t.id,
        studentId: sps[0]!.id,
        key: "name:x",
        name: "X",
        correct: 1,
        wrong: 2,
        blank: 0,
        score: 1,
        maxScore: 3,
        percent: 33,
        answers: "cww",
      },
    });
    const e = await prisma.essay.create({ data: { userId: sps[0]!.userId, prompt: "Vatan", text: "...", status: "AI_CHECKED" } });
    await prisma.essayReview.create({ data: { essayId: e.id, source: "AI", totalScore: 15, criteria: [] } });
    const d2 = (await app.inject({ method: "GET", url: `/api/me/children/${sps[0]!.id}`, headers: P })).json();
    expect(d2.tests).toEqual([]);
    expect(d2.pendingTests).toMatchObject([{ title: "Yopiq mock" }]);
    expect(d2.essays).toMatchObject([{ title: "Vatan", source: "ai", score: 15 }]);
    await prisma.externalTest.delete({ where: { id: t.id } });
  });
});
