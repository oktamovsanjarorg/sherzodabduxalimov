import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { OWNER, createApp, login, parentTgId } from "./helpers";

const prisma = new PrismaClient();
const TAG = "E2E-merge";
const KEEP = 900001030;
const DROP = 900001031;
const STAFF = { owner: 900001032, assistant: 900001033 };
const tgs = [KEEP, DROP, STAFF.owner, STAFF.assistant].map(BigInt);
const parents = [KEEP, DROP].map(parentTgId);

async function cleanup() {
  await prisma.user.deleteMany({ where: { OR: [{ telegramId: { in: [...tgs, ...parents] } }, { firstName: { startsWith: TAG } }] } });
  await prisma.group.deleteMany({ where: { name: { startsWith: TAG } } });
}

describe("bitta o'quvchining ikki Telegram hisobi birlashtiriladi (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  let A: Record<string, string>;
  let groupId = "";
  const req = (method: "GET" | "POST", url: string, payload?: object, headers = H) => app.inject({ method, url: `/api${url}`, headers, payload });
  const sid = async (tg: number) => (await prisma.studentProfile.findFirstOrThrow({ where: { user: { telegramId: BigInt(tg) } } })).id;
  const day = (d: string) => new Date(`${d}T00:00:00Z`);
  let keepId = "";
  let dropId = "";

  beforeAll(async () => {
    await cleanup();
    app = await createApp();
    H = (await login(app, STAFF.owner, "Ega", OWNER)).headers;
    await login(app, STAFF.assistant, "Yordamchi");
    await prisma.user.update({ where: { telegramId: BigInt(STAFF.assistant) }, data: { role: "ASSISTANT" } });
    A = (await login(app, STAFF.assistant, "Yordamchi")).headers;
    groupId = (await req("POST", "/admin/groups", { name: `${TAG} guruh` })).json().id;
    await login(app, KEEP, "Nodira", undefined, { withParent: false });
    await login(app, DROP, "Nodira"); // ota-ona shu (ikkinchi) hisobga ulangan, tasdiqlangan
    [keepId, dropId] = [await sid(KEEP), await sid(DROP)];
    await prisma.studentProfile.update({ where: { id: dropId }, data: { groupId, school: "12-maktab" } });
    await prisma.attendance.createMany({
      data: [
        { groupId, studentId: keepId, date: day("2026-12-01"), status: "PRESENT" },
        { groupId, studentId: dropId, date: day("2026-12-01"), status: "ABSENT" },
        { groupId, studentId: dropId, date: day("2026-12-03"), status: "PRESENT" },
      ],
    });
    const dropUser = await prisma.user.findUniqueOrThrow({ where: { telegramId: BigInt(DROP) } });
    await prisma.chatMessage.create({ data: { userId: dropUser.id, direction: "IN", via: "bot", text: "Salom" } });
  });
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
    await app?.close();
  });

  it("faqat ega; ikkala hisob ham botdagi o'quvchi bo'lishi kerak", async () => {
    expect((await req("POST", `/admin/students/${keepId}/merge`, { dropStudentId: dropId }, A)).statusCode).toBe(403);
    expect((await req("POST", `/admin/students/${keepId}/merge`, { dropStudentId: keepId })).statusCode).toBe(400);
    const ph = (await req("POST", "/admin/students", { firstName: `${TAG}Qolda` })).json().studentId;
    expect((await req("POST", `/admin/students/${keepId}/merge`, { dropStudentId: ph })).statusCode).toBe(400);
  });

  it("ota-ona, guruh, davomat va yozishma qoladigan hisobga o'tadi; to'qnashuvda u ustun", async () => {
    const res = await req("POST", `/admin/students/${keepId}/merge`, { dropStudentId: dropId });
    expect(res.statusCode).toBe(200);
    expect(await prisma.studentProfile.findUnique({ where: { id: dropId } })).toBeNull();
    expect(await prisma.user.findUnique({ where: { telegramId: BigInt(DROP) } })).toBeNull();
    const sp = await prisma.studentProfile.findUniqueOrThrow({
      where: { id: keepId },
      include: { parents: true, user: { include: { chatMessages: true } } },
    });
    expect(sp.groupId).toBe(groupId);
    expect(sp.school).toBe("12-maktab");
    expect(sp.parents.map((l) => l.status)).toEqual(["APPROVED"]);
    expect(sp.user.chatMessages).toHaveLength(1);
    const att = await prisma.attendance.findMany({ where: { studentId: keepId }, orderBy: { date: "asc" } });
    expect(att.map((a) => a.status)).toEqual(["PRESENT", "PRESENT"]);
    expect(await prisma.offlinePayment.count({ where: { studentId: keepId } })).toBe(1);
    const log = await prisma.auditLog.findFirst({ where: { action: "student.merge_duplicate", entityId: keepId } });
    expect(log?.meta).toMatchObject({ from: dropId });
  });
});
