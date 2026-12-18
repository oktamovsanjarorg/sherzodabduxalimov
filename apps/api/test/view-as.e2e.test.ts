import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { OWNER, createApp, login, parentTgId } from "./helpers";

const prisma = new PrismaClient();
const TG = { owner: 900002201, assistant: 900002202, student: 900002203, other: 900002204 };
const ALL = [...Object.values(TG).map(BigInt), parentTgId(TG.student), parentTgId(TG.other)];

const cleanup = () => prisma.user.deleteMany({ where: { telegramId: { in: ALL } } });
const jwtPayload = (t: string) => JSON.parse(Buffer.from(t.split(".")[1]!, "base64url").toString());

describe("Ko'rish rejimi: ega o'quvchi/ota-onani aynan o'zi ko'rgandek ochadi, faqat o'qish (e2e)", () => {
  let app: NestFastifyApplication;
  let owner: Awaited<ReturnType<typeof login>>;
  let assistant: Awaited<ReturnType<typeof login>>;
  let student: Awaited<ReturnType<typeof login>>;
  let view: Record<string, string>;
  const call = (method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", url: string, headers: Record<string, string>, payload?: object) =>
    app.inject({ method, url: `/api${url}`, headers, payload });

  beforeAll(async () => {
    await cleanup();
    app = await createApp();
    owner = await login(app, TG.owner, "Ega", OWNER);
    assistant = await login(app, TG.assistant, "Yordamchi");
    await prisma.user.update({ where: { id: assistant.userId }, data: { role: "ASSISTANT", permissions: ["STUDENTS", "PARENTS", "PAYMENTS"] } });
    student = await login(app, TG.student, "Vali");
    await prisma.user.update({ where: { id: student.userId }, data: { lastName: "Aliyev" } });
    const res = await call("POST", "/admin/view-as", owner.headers, { userId: student.userId });
    expect(res.statusCode).toBe(200);
    view = { authorization: `Bearer ${res.json().token}` };
  });
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
    await app?.close();
  });

  it("faqat ega ochadi: yordamchi, o'quvchi va tokensiz — rad", async () => {
    expect((await call("POST", "/admin/view-as", assistant.headers, { userId: student.userId })).statusCode).toBe(403);
    expect((await call("POST", "/admin/view-as", student.headers, { userId: student.userId })).statusCode).toBe(403);
    expect((await call("POST", "/admin/view-as", {}, { userId: student.userId })).statusCode).toBe(401);
    expect((await call("GET", "/admin/view-as/search?q=Vali", assistant.headers)).statusCode).toBe(403);
  });

  it("ega o'quvchini qidirib topadi; xodimni ochib bo'lmaydi", async () => {
    const hits = (await call("GET", "/admin/view-as/search?q=vali", owner.headers)).json();
    expect(hits.map((h: { id: string }) => h.id)).toContain(student.userId);
    expect(hits.every((h: { role: string }) => h.role === "STUDENT" || h.role === "PARENT")).toBe(true);
    expect((await call("POST", "/admin/view-as", owner.headers, { userId: assistant.userId })).statusCode).toBe(404);
  });

  it("token qisqa muddatli (<= 30 daqiqa) va o'quvchi nomidan", async () => {
    const p = jwtPayload(view.authorization!.slice(7));
    expect(p.exp - p.iat).toBeLessThanOrEqual(30 * 60);
    expect(p.sub).toBe(student.userId);
    expect(p.imp).toEqual({ by: owner.userId });
  });

  it("o'quvchining o'z ilovasi: o'sha API javoblari (o'quvchi sessiyasida)", async () => {
    const mine = (await call("GET", "/me", view)).json();
    const own = (await call("GET", "/me", student.headers)).json();
    expect(mine).toEqual(own);
    expect(mine.role).toBe("STUDENT");
    for (const url of ["/courses", "/me/attendance", "/me/attempts", "/me/stats", "/me/chat", "/mocks"]) {
      const a = await call("GET", url, view);
      const b = await call("GET", url, student.headers);
      expect(a.statusCode, url).toBe(200);
      expect(a.json(), url).toEqual(b.json());
    }
  });

  it("har yozuvchi amal server darajasida 403 (VIEW_ONLY) va bazaga hech narsa tushmaydi", async () => {
    const tries: [Parameters<typeof call>[0], string, object?][] = [
      ["POST", "/me/chat", { text: "salom" }],
      ["PUT", "/me/name", { firstName: "Boshqa", lastName: "Ism" }],
      ["POST", "/tests/yoq/attempts"],
      ["PUT", "/attempts/yoq/answers/yoq", { optionIds: [] }],
      ["POST", "/attempts/yoq/submit"],
      ["POST", "/essays", { text: "esse" }],
      ["POST", "/me/admin-link"],
      ["POST", "/admin/view-as", { userId: student.userId }],
      ["POST", "/lessons/yoq/complete"],
    ];
    for (const [m, url, body] of tries) {
      const r = await call(m, url, view, body);
      expect(r.statusCode, `${m} ${url}`).toBe(403);
      expect(r.json().code, `${m} ${url}`).toBe("VIEW_ONLY");
    }
    expect(await prisma.chatMessage.count({ where: { userId: student.userId } })).toBe(0);
    expect(await prisma.user.findUnique({ where: { id: student.userId }, select: { firstName: true } })).toEqual({ firstName: "Vali" });
  });

  it("audit logda: kim, kimni, qachon", async () => {
    const log = await prisma.auditLog.findFirst({ where: { action: "view_as.open", entityId: student.userId } });
    expect(log).toMatchObject({ actorId: owner.userId, entity: "User" });
    expect(log!.createdAt.getTime()).toBeGreaterThan(Date.now() - 60_000);
  });

  it("ota-ona ilovasi ham shunday ochiladi (farzandlari ko'rinadi)", async () => {
    const parent = await prisma.user.findUniqueOrThrow({ where: { telegramId: parentTgId(TG.student) } });
    const res = await call("POST", "/admin/view-as", owner.headers, { userId: parent.id });
    expect(res.statusCode).toBe(200);
    const h = { authorization: `Bearer ${res.json().token}` };
    const kids = (await call("GET", "/me/children", h)).json();
    expect(kids).toHaveLength(1);
    expect((await call("POST", "/me/chat", h, { text: "x" })).statusCode).toBe(403);
  });

  it("ustoz bloklansa, uning ko'rish tokeni darhol o'ladi", async () => {
    await prisma.user.update({ where: { id: owner.userId }, data: { isBlocked: true } });
    expect((await call("GET", "/me", view)).statusCode).toBe(401);
    await prisma.user.update({ where: { id: owner.userId }, data: { isBlocked: false } });
    expect((await call("GET", "/me", view)).statusCode).toBe(200);
  });
});
