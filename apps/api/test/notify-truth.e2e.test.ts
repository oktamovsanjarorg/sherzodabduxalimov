import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { addDays, tashkentToday } from "@onatili/shared";
import { internalKey } from "@onatili/shared/server";
import { Queue } from "bullmq";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { isRecalled, runAnnouncement } from "../src/announce/announce-runner";
import { redisConnection } from "../src/media/queue";
import { NOTIFY_QUEUE, type NotifyJob } from "../src/notify/notify.service";
import { BOT_TOKEN, OWNER, createApp, login, parentTgId } from "./helpers";

const prisma = new PrismaClient();
const TAG = "E2E-zzn";
const TG = { owner: 900881001, s1: 900881002, s2: 900881003, mom: 900881004, kid: 900881005 };
const ids = [...Object.values(TG).map(BigInt), ...Object.values(TG).map(parentTgId)];
const queue = new Queue<NotifyJob>(NOTIFY_QUEUE, { prefix: "onatili-e2e", connection: redisConnection(process.env.REDIS_URL ?? "redis://localhost:6381") });

async function cleanup() {
  await prisma.trashItem.deleteMany({ where: { title: { contains: TAG } } });
  await prisma.announcement.deleteMany({ where: { text: { startsWith: TAG } } });
  await prisma.user.deleteMany({ where: { OR: [{ telegramId: { in: ids } }, { firstName: { startsWith: TAG } }] } });
  await prisma.pendingParent.deleteMany({ where: { telegramId: { in: ids } } });
  await prisma.group.deleteMany({ where: { name: { startsWith: TAG } } });
}

describe("xabar: eslatma soni, qaytarilgan e'lon, ota-ona ulanishi (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  let groupId = "";
  const req = (method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", url: string, payload?: object, headers = H) =>
    app.inject({ method, url: `/api${url}`, headers, payload });
  const internal = (path: string, payload: object) =>
    app.inject({ method: "POST", url: `/api/internal/${path}`, headers: { "x-internal-key": internalKey(BOT_TOKEN) }, payload }).then((r) => r.json());
  const jobs = async () => (await queue.getJobs(["waiting", "delayed", "prioritized", "paused"])).map((j) => j.data);
  const add = async (firstName: string, extra: object = {}): Promise<string> =>
    (await req("POST", "/admin/students", { firstName: `${TAG} ${firstName}`, groupId, ...extra })).json().studentId;

  beforeAll(async () => {
    await cleanup();
    app = await createApp();
    H = (await login(app, TG.owner, "Ega", OWNER)).headers;
    groupId = (await req("POST", "/admin/groups", { name: `${TAG} guruh` })).json().id;
    await req("PATCH", `/admin/offline-payments/groups/${groupId}/fee`, { monthlyFeeUzs: 400_000 });
  });
  beforeEach(async () => {
    await queue.obliterate({ force: true });
  });
  afterAll(async () => {
    await cleanup();
    await queue.close();
    await prisma.$disconnect();
    await app?.close();
  });

  it("eslatma: Telegram'i yo'q va ota-onasi ulanmagan qarzdorga «yuborildi» deb yozilmaydi va sanalmaydi", async () => {
    const id = await add("Telegramsiz", { startedOn: addDays(tashkentToday(), -60) });
    const r = (await req("POST", "/admin/offline-payments/remind", { groupId, studentIds: [id] })).json();
    expect(await jobs()).toHaveLength(0); // haqiqatda hech kimga hech narsa ketmadi
    const notes = (await prisma.paymentFollowUp.findMany({ where: { studentId: id } })).map((n) => n.note);
    expect.soft(r).toMatchObject({ messages: 0 });
    expect(notes).toEqual([]);
  });

  it("e'lon qaytarib olinib, darhol o'chirilsa: navbatda qolgani ketmaydi", async () => {
    for (const tg of [TG.s1, TG.s2]) {
      const { userId } = await login(app, tg, "Ali");
      const sp = await prisma.studentProfile.findUniqueOrThrow({ where: { userId } });
      await req("POST", `/admin/groups/${groupId}/students`, { studentIds: [sp.id] });
    }
    await queue.obliterate({ force: true });
    const a = (await req("POST", "/admin/announcements", { text: `${TAG} xato`, audience: { roles: ["STUDENT", "PARENT"], groupIds: [groupId] } })).json();
    await req("POST", `/admin/announcements/${a.id}/send`, {});
    expect(await runAnnouncement(prisma, queue, "https://a.test", a.id)).toBe(4);
    const waiting = (await jobs()).filter((j) => j.recipientId);
    expect((await req("POST", `/admin/announcements/${a.id}/recall`)).statusCode).toBeLessThan(300);
    expect(await Promise.all(waiting.map((j) => isRecalled(prisma, j)))).toEqual([true, true, true, true]);
    expect((await req("DELETE", `/admin/announcements/${a.id}`)).statusCode).toBe(200);
    // Worker yuborishdan oldin shuni so'raydi
    expect(await Promise.all(waiting.map((j) => isRecalled(prisma, j)))).toEqual([true, true, true, true]);
  });

  it("birlashtirish: tasdiqlangan ota-ona ulanishi kutilayotgani bilan almashib qolmaydi", async () => {
    const listed = await add("Sora");
    const card = (await req("GET", `/admin/students/${listed}`)).json();
    const from = { id: TG.mom, first_name: "Ona" };
    const contact = { phone_number: "998901881004", user_id: TG.mom };
    // Ona ustoz bergan havola bilan ulanadi, ustoz tasdiqlaydi
    await internal("parent-pending", { from, code: card.parentInviteUrl.split("start=p_")[1] });
    expect((await internal("parent-link", { code: card.parentInviteUrl.split("start=p_")[1], from, contact })).status).toBe("created");
    await prisma.parentLink.updateMany({ where: { studentId: listed }, data: { status: "APPROVED" } });
    // Farzandi botga o'zi kirgan, onasiga o'z havolasini ham yuborgan
    const kid = await login(app, TG.kid, "Sora", undefined, { withParent: false, accepted: false, paid: false });
    const real = await prisma.studentProfile.findUniqueOrThrow({ where: { userId: kid.userId } });
    expect((await internal("parent-link", { code: real.parentLinkCode, from, contact })).status).toBe("created");
    // Endi farzand ustoz havolasini ochadi: ikki yozuv birlashadi
    expect((await internal("claim-student", { code: card.inviteUrl.split("start=s_")[1], from: { id: TG.kid, first_name: "Sora" } })).status).toBe("claimed");
    const mom = await prisma.user.findUniqueOrThrow({ where: { telegramId: BigInt(TG.mom) } });
    const links = await prisma.parentLink.findMany({ where: { parentId: mom.id }, select: { status: true } });
    expect(links).toEqual([{ status: "APPROVED" }]);
  });
});
