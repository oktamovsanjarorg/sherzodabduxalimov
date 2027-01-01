import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { internalKey } from "@onatili/shared/server";
import { TrashService } from "../src/trash/trash.service";
import { BOT_TOKEN, OWNER, createApp, login } from "./helpers";

const prisma = new PrismaClient();
const TAG = "E2E-zzmerge";
const TG = { owner: 900071500, keep2: 900071506, drop2: 900071507, keep3: 900071508, drop3: 900071509, mum: 900071510 };
const ids = Object.values(TG).map(BigInt);

async function cleanup() {
  await prisma.trashItem.deleteMany({ where: { OR: [{ title: { contains: TAG } }, { title: { contains: "Zzm" } }] } });
  await prisma.announcement.deleteMany({ where: { text: { startsWith: TAG } } });
  await prisma.essayBatch.deleteMany({ where: { prompt: { startsWith: TAG } } });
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

  it("dars, eʼlon va guruh essesi korzinkada turganda ikki hisob birlashsa ham tiklanadi; ota-onaning eski havolasi ishlaydi", async () => {
    const [k, d] = [await enter(TG.keep3, "Zzm Tort"), await enter(TG.drop3, "Zzm Tort")];
    const [keep, drop] = [await profile(TG.keep3), await profile(TG.drop3)];
    const course = await prisma.course.create({
      data: { title: `${TAG} kurs3`, topics: { create: { title: `${TAG} m3`, lessons: { create: { title: `${TAG} d3` } } } } },
      include: { topics: { include: { lessons: true } } },
    });
    const lessonId = course.topics[0]?.lessons[0]?.id ?? "";
    await prisma.lessonProgress.createMany({
      data: [
        { userId: k, lessonId },
        { userId: d, lessonId, completedAt: new Date() },
      ],
    });
    const ann = await prisma.announcement.create({
      data: {
        text: `${TAG} eʼlon`,
        audience: {},
        recipients: { create: [k, d].map((userId, n) => ({ userId, chatId: BigInt(900071520 + n), role: "STUDENT" })) },
      },
    });
    const essay = (userId: string, text: string) => ({ userId, text, prompt: `${TAG} mavzu`, mode: "TEACHER" as const, status: "REVIEWED" as const });
    const batch = await prisma.essayBatch.create({
      data: { groupName: TAG, prompt: `${TAG} mavzu`, essays: { create: [essay(k, "birinchi"), essay(d, "ikkinchi")] } },
    });
    const trash = app.get(TrashService);
    const binned: string[] = [];
    for (const [kind, id] of [
      ["LESSON", lessonId],
      ["ANNOUNCEMENT", ann.id],
      ["ESSAY_BATCH", batch.id],
    ] as const)
      binned.push((await trash.remove({ kind, id, title: `${TAG} ${kind}`, actorId: null })).trashId);

    const code = drop.parentLinkCode;
    expect((await req("POST", `/admin/students/${keep.id}/merge`, { dropStudentId: drop.id })).statusCode).toBe(200);
    for (const id of binned) {
      const r = await req("POST", `/admin/trash/${id}/restore`);
      expect(r.statusCode, r.body).toBe(200);
    }
    expect((await prisma.lessonProgress.findMany({ where: { lessonId } })).map((x) => [x.userId, !!x.completedAt])).toEqual([[k, true]]);
    expect(await prisma.announcementRecipient.count({ where: { announcementId: ann.id } })).toBe(1);
    // Ikkala esse ham bor: biri guruhda, ikkinchisi alohida
    const essays = await prisma.essay.findMany({ where: { userId: k }, select: { text: true, batchId: true } });
    expect(essays.map((e) => e.text).sort()).toEqual(["birinchi", "ikkinchi"]);
    expect(essays.filter((e) => e.batchId === batch.id)).toHaveLength(1);

    const res = await app.inject({
      method: "POST",
      url: "/api/internal/parent-pending",
      headers: { "x-internal-key": internalKey(BOT_TOKEN) },
      payload: { from: { id: TG.mum, first_name: "Ona" }, code },
    });
    expect(res.json().status).toBe("ok");
    await prisma.essay.deleteMany({ where: { userId: k } });
  });
});
