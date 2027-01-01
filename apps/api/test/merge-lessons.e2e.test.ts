import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { OWNER, createApp, login } from "./helpers";

const prisma = new PrismaClient();
const TAG = "E2E-zzmerge";
const TG = { owner: 900071500, keep2: 900071506, drop2: 900071507 };
const ids = Object.values(TG).map(BigInt);

async function cleanup() {
  await prisma.trashItem.deleteMany({ where: { OR: [{ title: { contains: TAG } }, { title: { contains: "Zzm" } }] } });
  await prisma.course.deleteMany({ where: { title: { startsWith: TAG } } });
  await prisma.user.deleteMany({ where: { OR: [{ telegramId: { in: ids } }, { firstName: { startsWith: TAG } }] } });
}

describe("hisoblarni birlashtirish: dars (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  const req = (method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", url: string, payload?: object) =>
    app.inject({ method, url: `/api${url}`, headers: H, payload });
  const profile = (tg: number) => prisma.studentProfile.findFirstOrThrow({ where: { user: { telegramId: BigInt(tg) } } });
  const enter = async (tg: number, name: string) => (await login(app, tg, name, undefined, { withParent: false, accepted: false, paid: false })).userId;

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

  it("ikki hisob birlashganda tugatilgan dars tugatilganligicha qoladi", async () => {
    const [k, d] = [await enter(TG.keep2, "Zzm Uch"), await enter(TG.drop2, "Zzm Uch")];
    const course = await prisma.course.create({
      data: { title: `${TAG} kurs2`, topics: { create: { title: `${TAG} m`, lessons: { create: { title: `${TAG} d2` } } } } },
      include: { topics: { include: { lessons: true } } },
    });
    const lessonId = course.topics[0]!.lessons[0]!.id;
    await prisma.lessonProgress.createMany({
      data: [
        { userId: k, lessonId },
        { userId: d, lessonId, completedAt: new Date() },
      ],
    });
    const [keep, drop] = [await profile(TG.keep2), await profile(TG.drop2)];
    expect((await req("POST", `/admin/students/${keep.id}/merge`, { dropStudentId: drop.id })).statusCode).toBe(200);
    const p = await prisma.lessonProgress.findFirstOrThrow({ where: { userId: k, lessonId } });
    expect(p.completedAt).not.toBeNull();
  });
});
