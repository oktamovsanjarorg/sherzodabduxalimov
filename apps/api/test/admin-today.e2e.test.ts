import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { addDays, tashkentToday, type AdminToday, type GradingQueue, type GradingSource, type Permission } from "@onatili/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { OWNER, createApp, login, parentTgId } from "./helpers";

const prisma = new PrismaClient();
const IDS = { owner: 900001401, assistant: 900001402, a: 900001403, b: 900001404, newcomer: 900001405 };
const ALL = Object.values(IDS).flatMap((id) => [BigInt(id), parentTgId(id)]);
const TAG = "E2E panel bugun";
const CODE = "E2E-PT-1";
const today = tashkentToday();
const dateCol = (ymd: string) => new Date(`${ymd}T00:00:00Z`);

async function cleanup() {
  await prisma.externalTest.deleteMany({ where: { code: CODE } });
  await prisma.essayBatch.deleteMany({ where: { groupName: { startsWith: TAG } } });
  await prisma.user.deleteMany({ where: { telegramId: { in: ALL } } });
  await prisma.group.deleteMany({ where: { name: { startsWith: TAG } } });
}

describe("R-03: panel «Bugun» sonlari va baholash navbati (e2e)", () => {
  let app: NestFastifyApplication;
  let O: Record<string, string>;
  let ownerId: string;
  let groupId: string;
  let sa: { id: string; userId: string };
  let sb: { id: string; userId: string };
  const get = async <T>(url: string, headers = O) => (await app.inject({ method: "GET", url: `/api${url}`, headers })).json() as T;
  const view = () => get<AdminToday>("/admin/today");
  const queue = () => get<GradingQueue>("/admin/grading-queue");
  const source = async (id: string) => (await queue()).sources.find((s) => "id" in s && s.id === id) as Extract<GradingSource, { id: string }> | undefined;

  beforeAll(async () => {
    await cleanup();
    app = await createApp();
    const owner = await login(app, IDS.owner, "Ega", OWNER);
    O = owner.headers;
    ownerId = owner.userId;
    groupId = (await prisma.group.create({ data: { name: `${TAG} 1`, schedule: "Har kuni 00:00", monthlyFeeUzs: 350_000 } })).id;
    const join = async (tgId: number, name: string) => {
      const s = await login(app, tgId, name);
      return prisma.studentProfile.update({ where: { userId: s.userId }, data: { groupId }, select: { id: true, userId: true } });
    };
    sa = await join(IDS.a, "Madina");
    sb = await join(IDS.b, "Bekzod");
  });
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
    await app?.close();
  });

  it("ruxsat: o'quvchiga yopiq; yordamchi faqat ruxsati bor sonlarni ko'radi", async () => {
    const student = await login(app, IDS.a, "Madina");
    const code = async (url: string, headers: Record<string, string>) => (await app.inject({ method: "GET", url: `/api${url}`, headers })).statusCode;
    expect(await code("/admin/today", student.headers)).toBe(403);
    expect(await code("/admin/grading-queue", student.headers)).toBe(403);
    expect(await code("/admin/today", {})).toBe(401);

    const a = await login(app, IDS.assistant, "Yordamchi");
    const perms = (permissions: Permission[]) => prisma.user.update({ where: { id: a.userId }, data: { role: "ASSISTANT", permissions } });
    await perms([]);
    const bare = await get<AdminToday>("/admin/today", a.headers);
    expect(bare.todo).toEqual({ overduePayments: null, receipts: null, newStudents: null, parentRequests: null, waitingMessages: null, grading: null });
    // Darslar hamma xodimga ko'rinadi
    expect(bare.lessons.some((l) => l.groupId === groupId)).toBe(true);
    expect(await code("/admin/grading-queue", a.headers)).toBe(403);

    await perms(["ESSAYS"]);
    const essays = await get<AdminToday>("/admin/today", a.headers);
    expect(essays.todo.grading).toEqual(expect.any(Number));
    expect(essays.todo.overduePayments).toBeNull();
    expect(await code("/admin/grading-queue", a.headers)).toBe(200);
  });

  it("kutayotgan ishlar: qarzdor, yangi o'quvchi, ota-ona so'rovi, javobsiz xabar", async () => {
    const before = (await view()).todo;
    // 40 kun oldin boshlagan, davri 20 kun oldin tugagan: qarzdor
    await prisma.offlinePayment.updateMany({
      where: { studentId: sa.id },
      data: { amountUzs: 350_000, periodStart: dateCol(addDays(today, -50)), periodEnd: dateCol(addDays(today, -20)) },
    });
    await prisma.studentProfile.update({ where: { id: sa.id }, data: { startedOn: dateCol(addDays(today, -50)) } });
    const newcomer = await login(app, IDS.newcomer, "Yangi", undefined, { withParent: false });
    const sp = await prisma.studentProfile.findUniqueOrThrow({ where: { userId: newcomer.userId } });
    const parent = await prisma.user.findUniqueOrThrow({ where: { telegramId: parentTgId(IDS.a) } });
    await prisma.parentLink.create({ data: { parentId: parent.id, studentId: sp.id, status: "PENDING" } });
    await prisma.chatMessage.create({ data: { userId: parent.id, direction: "IN", text: "Assalomu alaykum", via: "bot" } });

    const after = (await view()).todo;
    expect(after.overduePayments!.count).toBe(before.overduePayments!.count + 1);
    expect(after.overduePayments!.maxDays).toBeGreaterThanOrEqual(20);
    expect(after.newStudents).toBe(before.newStudents! + 1);
    expect(after.parentRequests).toBe(before.parentRequests! + 1);
    expect(after.waitingMessages).toBe(before.waitingMessages! + 1);
    expect(after.receipts).toBe(before.receipts);
    // «Ko'rib chiqish»da arxivga olingan o'quvchi endi kutmaydi: «Bugun» va menyu belgisi ro'yxat bilan bir xil
    await prisma.studentProfile.update({ where: { id: sp.id }, data: { archivedAt: new Date() } });
    expect((await view()).todo.newStudents).toBe(before.newStudents);
  });

  it("bugungi darslar: vaqt tartibida, holati va kelganlar soni", async () => {
    const late = await prisma.group.create({ data: { name: `${TAG} kech`, schedule: "Har kuni 23:59" } });
    const vague = await prisma.group.create({ data: { name: `${TAG} jadvalsiz` } });
    const mk = (gid: string, n: number) =>
      prisma.user.create({
        data: { firstName: `${TAG} ${n}`, role: "STUDENT", telegramId: null, student: { create: { parentLinkCode: `${CODE}-${gid}-${n}`, groupId: gid } } },
      });
    const extra = [await mk(late.id, 1), await mk(vague.id, 2)];

    let v = await view();
    const mine = () => v.lessons.filter((l) => l.name.startsWith(TAG));
    expect(mine()).toMatchObject([
      { groupId, startMin: 0, students: 2, marked: 0, present: 0, state: "NOW" },
      { groupId: late.id, startMin: 23 * 60 + 59, students: 1, state: "LATER" },
    ]);
    // Jadvaldan kun tushunilmagan guruh taxmin qilinmaydi
    expect(v.lessons.some((l) => l.groupId === vague.id)).toBe(false);
    expect(v.date).toBe(today);

    await prisma.attendance.create({ data: { groupId, studentId: sa.id, date: dateCol(today), status: "PRESENT", grade: 5 } });
    await prisma.attendance.create({ data: { groupId, studentId: sb.id, date: dateCol(today), status: "ABSENT" } });
    v = await view();
    expect(mine()[0]).toMatchObject({ groupId, marked: 2, present: 1, state: "DONE" });
    // Davomati olingan dars «keyingi» emas
    expect(v.nextLessonGroupId).not.toBe(groupId);
    await prisma.user.deleteMany({ where: { id: { in: extra.map((u) => u.id) } } });
  });

  it("baholash navbati: sinov yozma ishi, guruh essesi va ustozga yuborilganlar bitta ro'yxatda", async () => {
    const before = await queue();
    const beforeSent = before.sources.find((s) => s.kind === "SENT")?.waiting ?? 0;

    // Sinov: biri varag'i bilan kutmoqda, biri baholangan, birining varag'i yo'q; test balisiz natija hisobga kirmaydi
    const t = await prisma.externalTest.create({ data: { source: "CSV", code: CODE, title: "Milliy sinov", questionCount: 1, takenAt: new Date() } });
    const res = (key: string, extra: object) =>
      prisma.externalResult.create({
        data: { testId: t.id, key, name: key, correct: 1, wrong: 0, blank: 0, score: 1, maxScore: 1, percent: 100, answers: "c", testScore: 50, ...extra },
      });
    const waiting = await res("name:w", {});
    await res("name:d", { essayScore: 20 });
    await res("name:n", {});
    await res("name:x", { testScore: null });
    const old = new Date("2020-01-01T00:00:00Z");
    await prisma.externalEssay.create({ data: { resultId: waiting.id, imageUrls: ["essays/external/x/1.jpg"], status: "CHECKED", createdAt: old } });
    expect(await source(t.id)).toMatchObject({ kind: "TEST", title: "Milliy sinov", published: false, waiting: 1, done: 1, noPages: 1, nextId: waiting.id });

    // Guruh essesi: 2 o'quvchidan birining varag'i bor
    const batch = await prisma.essayBatch.create({ data: { groupId, groupName: `${TAG} 1`, prompt: "Kitob o'qish odat bo'lishi kerakmi?" } });
    const essay = await prisma.essay.create({
      data: { userId: sa.userId, prompt: batch.prompt, status: "AI_CHECKED", batchId: batch.id, enteredById: ownerId, imageUrls: ["essays/x/1.jpg"] },
    });
    expect(await source(batch.id)).toMatchObject({ kind: "GROUP_ESSAY", groupName: `${TAG} 1`, waiting: 1, done: 0, noPages: 1, nextId: essay.id });

    // Ustozga yuborilgan (to'lovi tasdiqlangan)
    const sentEssay = await prisma.essay.create({
      data: { userId: sb.userId, mode: "TEACHER", prompt: "Vatan", status: "SUBMITTED", imageUrls: ["essays/y/1.jpg"] },
    });
    const q = await queue();
    expect(q.sources.find((s) => s.kind === "SENT")).toMatchObject({ waiting: beforeSent + 1 });
    expect(q.waiting).toBe(before.waiting + 3);
    expect(q.totalEssays).toBe(before.totalEssays + 2);
    // "Navbatdan boshlash": eng eski kutayotgani (2020-yildagi sinov varag'i)
    expect(q.oldestAt).toBe(old.toISOString());
    expect(q.next).toEqual({ kind: "TEST", sourceId: t.id, id: waiting.id });
    expect(q.sources[0]).toMatchObject({ kind: "TEST", id: t.id });
    // Bosh sahifadagi son navbat bilan bir xil
    expect((await view()).todo.grading).toBe(q.waiting);

    // Ustoz baholadi: guruh essesi «tayyor»ga o'tadi, lekin e'lon qilinmagani va varaqsizi bor ekan navbatda qoladi
    const mine = (await view()).mine;
    await prisma.essayReview.create({ data: { essayId: essay.id, source: "TEACHER", reviewerId: ownerId, totalScore: 19, criteria: [] } });
    await prisma.externalResult.update({ where: { id: waiting.id }, data: { essayScore: 18 } });
    await prisma.externalEssay.update({ where: { resultId: waiting.id }, data: { reviewedById: ownerId, reviewedAt: new Date() } });
    expect(await source(batch.id)).toMatchObject({ waiting: 0, done: 1, noPages: 1, nextId: null });
    expect(await source(t.id)).toMatchObject({ waiting: 0, done: 2, noPages: 1 });
    expect((await view()).mine).toEqual({ gradedToday: mine.gradedToday + 2, gradedWeek: mine.gradedWeek + 2 });
    expect((await queue()).waiting).toBe(before.waiting + 1);

    // E'lon qilingach kutayotgani yo'q manba navbatdan chiqadi
    await prisma.essayBatch.update({ where: { id: batch.id }, data: { publishedAt: new Date() } });
    await prisma.externalTest.update({ where: { id: t.id }, data: { publishedAt: new Date() } });
    // Sinovda faqat test qismi yuborilgan: varaqsiz yozma ish hali navbatda
    expect(await source(t.id)).toMatchObject({ published: false, noPages: 1 });
    await prisma.externalTest.update({ where: { id: t.id }, data: { essayPublishedAt: new Date() } });
    expect(await source(batch.id)).toBeUndefined();
    expect(await source(t.id)).toBeUndefined();
    await prisma.essay.delete({ where: { id: sentEssay.id } });
  });
});
