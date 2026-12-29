import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { Queue } from "bullmq";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { isRecalled, recordDelivery, runAnnouncement } from "../src/announce/announce-runner";
import { redisConnection } from "../src/media/queue";
import { NOTIFY_QUEUE, type NotifyJob } from "../src/notify/notify.service";
import { OWNER, createApp, login, parentTgId } from "./helpers";

const prisma = new PrismaClient();
const TG = { owner: 900774101, s1: 900774102, s2: 900774103 };
const TAG = "E2E-qaytarish";

async function cleanup() {
  await prisma.announcement.deleteMany({ where: { text: { startsWith: TAG } } });
  await prisma.user.deleteMany({ where: { telegramId: { in: [...Object.values(TG).map(BigInt), parentTgId(TG.s1), parentTgId(TG.s2)] } } });
  await prisma.group.deleteMany({ where: { name: { startsWith: TAG } } });
}

describe("E'lon yuborilayotganda: qaytarib olish, qayta yuborish va uzilish (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  let groupId = "";
  const queue = new Queue<NotifyJob>(NOTIFY_QUEUE, {
    prefix: "onatili-e2e",
    connection: redisConnection(process.env.REDIS_URL ?? "redis://localhost:6381"),
  });
  const req = (method: "GET" | "POST", url: string, payload?: object) => app.inject({ method, url: `/api${url}`, headers: H, payload });
  const scheduled = async (t: string) => {
    const a = (await req("POST", "/admin/announcements", { text: `${TAG} ${t}`, audience: { roles: ["STUDENT", "PARENT"], groupIds: [groupId] } })).json();
    expect((await req("POST", `/admin/announcements/${a.id}/send`, {})).json().status).toBe("SCHEDULED");
    return a.id as string;
  };
  const jobs = async (t: string) =>
    (await queue.getJobs(["waiting", "delayed", "prioritized", "paused"])).filter((j) => j.data.text.includes(`${TAG} ${t}`) && !j.data.deleteMessageId);

  beforeAll(async () => {
    await cleanup();
    app = await createApp();
    H = (await login(app, TG.owner, "Ega", OWNER)).headers;
    groupId = (await req("POST", "/admin/groups", { name: `${TAG} guruh` })).json().id;
    const ids: string[] = [];
    for (const tg of [TG.s1, TG.s2]) {
      const { userId } = await login(app, tg, "Ali");
      ids.push((await prisma.studentProfile.findUniqueOrThrow({ where: { userId } })).id);
    }
    await req("POST", `/admin/groups/${groupId}/students`, { studentIds: ids });
    await queue.obliterate({ force: true });
  });
  afterAll(async () => {
    await queue.obliterate({ force: true });
    await queue.close();
    await cleanup();
    await prisma.$disconnect();
    await app?.close();
  });

  it("qaytarib olinganda hali ketmaganlari ham to'xtaydi va qayta yuborilmaydi", async () => {
    const id = await scheduled("bir");
    expect(await runAnnouncement(prisma, queue, "https://a.test", id)).toBe(4);
    const [first] = await jobs("bir");
    expect(await isRecalled(prisma, first!.data)).toBe(false);
    await recordDelivery(prisma, { data: first!.data }, { ok: true, status: 200, messageId: 5 });
    expect((await req("POST", `/admin/announcements/${id}/recall`)).statusCode).toBeLessThan(300);
    // Worker har xabardan oldin shuni so'raydi: navbatda qolgan uchtasi ketmaydi
    expect(await isRecalled(prisma, first!.data)).toBe(true);
    const d = (await req("GET", `/admin/announcements/${id}`)).json();
    expect(d.stats).toMatchObject({ pending: 0, failed: 3 });
    expect((await req("POST", `/admin/announcements/${id}/retry`)).statusCode).toBe(409);
  });

  it("«Qayta yuborish» ikki marta bosilsa ham hech kimga ikki nusxa bormaydi", async () => {
    const id = await scheduled("ikki");
    await runAnnouncement(prisma, queue, "https://a.test", id);
    const [first] = await jobs("ikki");
    await recordDelivery(prisma, { data: first!.data }, { ok: false, status: 400, description: "x" });
    await first!.remove();
    await req("POST", `/admin/announcements/${id}/retry`);
    await req("POST", `/admin/announcements/${id}/retry`);
    const chats = (await jobs("ikki")).map((j) => j.data.chatId);
    expect(chats).toHaveLength(4);
    expect(new Set(chats).size).toBe(4);
  });

  it("navbatga qo'yishda uzilish bo'lsa, keyingi urinishda hammaga boradi", async () => {
    const id = await scheduled("uch");
    const broken = { addBulk: () => Promise.reject(new Error("uzildi")) };
    await expect(runAnnouncement(prisma, broken as never, "https://a.test", id)).rejects.toThrow("uzildi");
    expect(await runAnnouncement(prisma, queue, "https://a.test", id)).toBe(4);
    expect((await req("GET", `/admin/announcements/${id}`)).json().status).toBe("SENT");
  });
});
