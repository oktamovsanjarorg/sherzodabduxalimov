import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { internalKey } from "@onatili/shared/server";
import { Queue } from "bullmq";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { redisConnection } from "../src/media/queue";
import { NOTIFY_QUEUE, type NotifyJob } from "../src/notify/notify.service";
import { BOT_TOKEN, OWNER, createApp, login } from "./helpers";

const prisma = new PrismaClient();
const TG = { owner: 900017001, mine: 900017002, other: 900017003, link: 900017004 };
const TAG = "E2E-claim";
const PHONES = ["+998901170001", "+998901170002", "+998901170003"];
const queue = new Queue<NotifyJob>(NOTIFY_QUEUE, { prefix: "onatili-e2e", connection: redisConnection(process.env.REDIS_URL!) });
const alerts = async () =>
  (await queue.getJobs(["waiting", "delayed", "prioritized"]))
    .map((j) => j.data)
    .filter((j) => j.chatId === String(TG.owner) && j.text.includes("bu men emas"));

async function cleanup() {
  await prisma.user.deleteMany({
    where: { OR: [{ telegramId: { in: Object.values(TG).map(BigInt) } }, { phone: { in: PHONES } }, { firstName: { startsWith: TAG } }] },
  });
  await prisma.group.deleteMany({ where: { name: { startsWith: TAG } } });
}

describe('"Bu sizmisiz?": telefon orqali birlashgan hisobni o\'quvchi tasdiqlaydi (e2e)', () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  const req = (method: "GET" | "POST", url: string, payload?: object, headers = H) => app.inject({ method, url: `/api${url}`, headers, payload });
  const internal = (path: string, payload: object) =>
    app.inject({ method: "POST", url: `/api/internal/${path}`, headers: { "x-internal-key": internalKey(BOT_TOKEN) }, payload });
  /** Bot: foydalanuvchi o'z raqamini ulashdi */
  const sharePhone = (id: number, phone: string) =>
    internal("user-phone", { from: { id, first_name: "tg_nick" }, contact: { phone_number: phone, user_id: id } });
  const student = (id: number) => login(app, id, "tg_nick", undefined, { withParent: false });

  beforeAll(async () => {
    await cleanup();
    app = await createApp();
    H = (await login(app, TG.owner, "Ega", OWNER)).headers;
    const groupId = (await req("POST", "/admin/groups", { name: `${TAG} guruh` })).json().id;
    const text = [`${TAG}Dilnoza Allayarova, 90 117 00 01`, `${TAG}Jasur Karimov, 90 117 00 02`, `${TAG}Madina Tosheva, 90 117 00 03`].join("\n");
    expect((await req("POST", "/admin/students/bulk", { groupId, text })).statusCode).toBeLessThan(300);
  });
  afterAll(async () => {
    await cleanup();
    await queue.close();
    await prisma.$disconnect();
    await app?.close();
  });

  it("raqam mos keldi: hisob birlashadi, ilova tasdiq so'raydi; «ha» dan keyin so'ramaydi", async () => {
    expect((await sharePhone(TG.mine, "998901170001")).json().status).toBe("merged");
    const s = await student(TG.mine);
    const me = (await req("GET", "/me", undefined, s.headers)).json();
    // Ekranda ustoz yozgan ism va guruh ko'rinadi (birlashganda hisobga o'tgan)
    expect(me).toMatchObject({
      claimCheck: true,
      firstName: `${TAG}Dilnoza`,
      lastName: "Allayarova",
      offlineGroup: { name: `${TAG} guruh` },
      needsName: false,
    });
    expect((await req("POST", "/me/claim-check", {}, s.headers)).statusCode).toBe(400);
    expect((await req("POST", "/me/claim-check", { mine: true }, s.headers)).json().claimCheck).toBe(false);
    expect((await req("GET", "/me", undefined, s.headers)).json().claimCheck).toBe(false);
    expect(await alerts()).toHaveLength(0);
  });

  it("«bu men emas»: ustozga bir marta xabar boradi, qayta so'ralmaydi", async () => {
    expect((await sharePhone(TG.other, "998901170002")).json().status).toBe("merged");
    const s = await student(TG.other);
    expect((await req("GET", "/me", undefined, s.headers)).json().claimCheck).toBe(true);
    expect((await req("POST", "/me/claim-check", { mine: false }, s.headers)).json().claimCheck).toBe(false);
    // Takror bosish (yoki ochiq qolgan ikkinchi oyna) ikkinchi xabar yubormaydi
    await req("POST", "/me/claim-check", { mine: false }, s.headers);
    const sent = await alerts();
    expect(sent).toHaveLength(1);
    expect(sent[0]?.text).toContain(`${TAG}Jasur Karimov`);
    expect(sent[0]?.text).toContain(`${TAG} guruh`);
  });

  it("shaxsiy havola orqali ulangan yoki ro'yxatda yo'q o'quvchidan so'ralmaydi", async () => {
    const row = (await req("GET", `/admin/roster?q=${TAG}Madina`)).json()[0];
    const code = (await prisma.studentProfile.findUniqueOrThrow({ where: { id: row.studentId } })).inviteCode;
    // Avval ilovaga kirgan, keyin shaxsiy havolani bosgan: hisoblar birlashadi, lekin havola aynan shu o'quvchiniki
    await student(TG.link);
    expect((await internal("claim-student", { code, from: { id: TG.link, first_name: "tg_nick" } })).json().status).toBe("claimed");
    const linked = await student(TG.link);
    expect((await req("GET", "/me", undefined, linked.headers)).json()).toMatchObject({ claimCheck: false, lastName: "Tosheva" });
    // Xodim ham so'ralmaydi
    expect((await req("GET", "/me")).json().claimCheck).toBe(false);
  });
});
