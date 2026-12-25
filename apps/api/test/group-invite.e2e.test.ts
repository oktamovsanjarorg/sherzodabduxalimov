import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { internalKey } from "@onatili/shared/server";
import { Queue } from "bullmq";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { redisConnection } from "../src/media/queue";
import { NOTIFY_QUEUE, type NotifyJob } from "../src/notify/notify.service";
import { BOT_TOKEN, OWNER, createApp, login } from "./helpers";

const prisma = new PrismaClient();
const TAG = "E2E-taklif";
const TG = {
  owner: 900025001,
  match: 900025002,
  stranger: 900025003,
  thief: 900025004,
  late: 900025005,
  parent: 900025006,
  twice: 900025007,
  noGroup: 900025008,
  elsewhere: 900025009,
  online: 900025010,
  blocked: 900025011,
  twin: 900025012,
  foreign: 900025013,
  parentFirst: 900025014,
  waiting: 900025015,
  sibling: 900025016,
  siblingLinked: 900025017,
  finished: 900025018,
};
const queue = new Queue<NotifyJob>(NOTIFY_QUEUE, { prefix: "onatili-e2e", connection: redisConnection(process.env.REDIS_URL!) });
const ownerMessages = async (part: string) =>
  (await queue.getJobs(["waiting", "delayed", "prioritized"])).map((j) => j.data).filter((j) => j.chatId === String(TG.owner) && j.text.includes(part));

async function cleanup() {
  await prisma.user.deleteMany({
    where: { OR: [{ telegramId: { in: Object.values(TG).map(BigInt) } }, { phone: { startsWith: "+99890125" } }, { firstName: { startsWith: TAG } }] },
  });
  await prisma.group.deleteMany({ where: { name: { startsWith: TAG } } });
}

describe("guruh havolasi (g_): telefoni ro'yxatda bor o'quvchi tasdiqsiz tushadi, qolgani ko'rib chiqishda (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  let groupId: string;
  let otherId: string;
  let code: string;
  const req = (method: "GET" | "POST" | "PATCH" | "DELETE", url: string, payload?: object, headers = H) =>
    app.inject({ method, url: `/api${url}`, headers, payload });
  const internal = async (path: string, payload: object) =>
    (await app.inject({ method: "POST", url: `/api/internal/${path}`, headers: { "x-internal-key": internalKey(BOT_TOKEN) }, payload })).json();
  const open = (id: number, c = code) => internal("join-group", { code: c, from: { id, first_name: "tg_nick" } });
  const share = (id: number, phone: string, userId = id) =>
    internal("user-phone", { from: { id, first_name: "tg_nick" }, contact: { phone_number: phone, user_id: userId } });
  const add = async (name: string, phone: string, group: string | null) =>
    (await req("POST", "/admin/students", { firstName: `${TAG}${name}`, lastName: "Karimov", phone, groupId: group })).json();
  const codeOf = (url: string) => url.split("start=g_")[1] ?? "";
  const profile = (id: number) => prisma.studentProfile.findFirst({ where: { user: { telegramId: BigInt(id) } }, include: { user: true } });
  const queued = async (id: number) => {
    const sp = await profile(id);
    return (await req("GET", "/admin/students/new")).json().rows.find((r: { studentId: string }) => r.studentId === sp?.id);
  };

  beforeAll(async () => {
    await cleanup();
    app = await createApp();
    H = (await login(app, TG.owner, "Ega", OWNER)).headers;
    groupId = (await req("POST", "/admin/groups", { name: `${TAG} A` })).json().id;
    otherId = (await req("POST", "/admin/groups", { name: `${TAG} B` })).json().id;
    code = codeOf((await req("POST", `/admin/groups/${groupId}/invite`)).json().inviteUrl);
  });
  afterAll(async () => {
    await cleanup();
    await queue.close();
    await prisma.$disconnect();
    await app?.close();
  });

  it("havola: boshida yo'q, kod uzun va tasodifiy, faqat xodimga, umumiy ro'yxatda chiqmaydi", async () => {
    expect((await req("GET", `/admin/groups/${otherId}/invite`)).json()).toEqual({ inviteUrl: null });
    expect(code).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect((await req("GET", `/admin/groups/${groupId}/invite`)).json().inviteUrl).toMatch(/^https:\/\/t\.me\/\w+\?start=g_/);
    expect((await req("GET", "/admin/groups")).json()[0].inviteUrl).toBeUndefined();
    expect((await req("GET", `/admin/groups/${groupId}/invite`, undefined, {})).statusCode).toBe(401);
    const s = await login(app, TG.online, "Online", undefined, { withParent: false, paid: false });
    expect((await req("POST", `/admin/groups/${groupId}/invite`, undefined, s.headers)).statusCode).toBe(403);
    expect((await req("POST", "/admin/groups/yoq/invite")).statusCode).toBe(404);
  });

  it("raqam mos: ro'yxatdagi yozuvga ulanadi, tasdiqsiz guruhda, ilova «Bu sizmisiz?» deb so'raydi", async () => {
    const created = await add("Aziz", "90 125 00 01", groupId);
    expect(created.inviteUrl).toMatch(/\?start=s_/);
    expect(await open(TG.match)).toEqual({ status: "ask_phone", groupName: `${TAG} A` });
    expect((await profile(TG.match))?.groupId).toBeNull(); // havolaning o'zi guruhga qo'shmaydi
    expect(await share(TG.match, "998901250001")).toMatchObject({
      status: "merged",
      join: { status: "joined", groupName: `${TAG} A`, name: `${TAG}Aziz Karimov`, needsName: false },
    });
    const sp = await profile(TG.match);
    expect(sp).toMatchObject({ groupId, invitedGroupId: null });
    expect(sp?.acceptedAt).not.toBeNull();
    expect(await queued(TG.match)).toBeUndefined();
    const s = await login(app, TG.match, "tg_nick", undefined, { withParent: false, accepted: false, paid: false });
    expect((await req("GET", "/me", undefined, s.headers)).json().claimCheck).toBe(true);
  });

  it("raqam mos emas: guruhga tushmaydi, ko'rib chiqishda guruhi bilan turadi, ustoz bir bosishda qo'shadi", async () => {
    await open(TG.stranger);
    expect(await internal("parent-pending/peek", { telegramId: TG.stranger })).toEqual({ pending: true });
    expect(await share(TG.stranger, "998901250099")).toMatchObject({ status: "saved", join: { status: "review", groupName: `${TAG} A`, needsName: true } });
    expect(await internal("parent-pending/peek", { telegramId: TG.stranger })).toEqual({ pending: false });
    expect((await profile(TG.stranger))?.groupId).toBeNull();
    expect((await queued(TG.stranger)).invitedGroup).toEqual({ id: groupId, name: `${TAG} A` });
    const id = (await profile(TG.stranger))?.id ?? "";
    expect((await req("GET", `/admin/students/${id}`)).json().invitedGroup).toEqual({ id: groupId, name: `${TAG} A` });

    // Ismini yozgach ustozga karta boradi: qaysi havoladan kelgani va shu guruh tugmasi birinchi
    await internal("student-name", { from: { id: TG.stranger, first_name: "tg_nick" }, firstName: "Begzod", lastName: "Notanish" });
    const [card] = await ownerMessages("Begzod Notanish");
    expect(card?.text).toContain(`«${TAG} A» guruhi`);
    expect(JSON.stringify(card)).toMatch(new RegExp(`st:g:${id}:${groupId}`));

    expect((await req("POST", `/admin/students/${id}/accept`, { groupId })).statusCode).toBe(200);
    expect(await profile(TG.stranger)).toMatchObject({ groupId, invitedGroupId: null });
  });

  it("birovning kontakti: raqam ro'yxatda bo'lsa ham ulanmaydi", async () => {
    await add("Egasi", "90 125 00 02", groupId);
    await open(TG.thief);
    expect(await share(TG.thief, "998901250002", TG.match)).toEqual({ status: "not_own_contact" });
    expect(await profile(TG.thief)).toMatchObject({ groupId: null, acceptedAt: null, user: { phone: null } });
    expect(await prisma.user.count({ where: { phone: "+998901250002", telegramId: null } })).toBe(1);
  });

  it("almashtirilgan, o'chirilgan, o'ylab topilgan havola va yopilgan guruh: ishlamaydi va hisob ochilmaydi", async () => {
    const old = code;
    code = codeOf((await req("POST", `/admin/groups/${groupId}/invite`)).json().inviteUrl);
    expect(code).not.toBe(old);
    expect(await open(TG.late, old)).toEqual({ status: "invalid" });
    expect((await req("DELETE", `/admin/groups/${groupId}/invite`)).json()).toEqual({ inviteUrl: null });
    expect(await open(TG.late)).toEqual({ status: "invalid" });
    expect(await open(TG.late, "abcdefgh")).toEqual({ status: "invalid" });
    code = codeOf((await req("POST", `/admin/groups/${groupId}/invite`)).json().inviteUrl);
    await req("PATCH", `/admin/groups/${groupId}`, { isActive: false });
    expect(await open(TG.late)).toEqual({ status: "invalid" });
    await req("PATCH", `/admin/groups/${groupId}`, { isActive: true });
    expect(await profile(TG.late)).toBeNull();
  });

  it("allaqachon guruhda: shu guruhda bo'lsa aytiladi, boshqasida bo'lsa o'z guruhida qoladi", async () => {
    expect(await open(TG.match)).toEqual({ status: "already", groupName: `${TAG} A` });
    const second = codeOf((await req("POST", `/admin/groups/${otherId}/invite`)).json().inviteUrl);
    expect(await open(TG.match, second)).toEqual({ status: "other_group", groupName: `${TAG} A` });
    expect(await profile(TG.match)).toMatchObject({ groupId, invitedGroupId: null });
    // Yozuvi B guruhida, A guruhining havolasini bosdi: B da qoladi
    await add("Boshqa", "90 125 00 03", otherId);
    await open(TG.elsewhere);
    expect(await share(TG.elsewhere, "998901250003")).toMatchObject({ join: { status: "joined", groupName: `${TAG} B` } });
    expect((await profile(TG.elsewhere))?.groupId).toBe(otherId);
  });

  it("guruhsiz yozuv: havoladagi guruhga tushadi", async () => {
    await add("Guruhsiz", "90 125 00 04", null);
    await open(TG.noGroup);
    expect(await share(TG.noGroup, "998901250004")).toMatchObject({ join: { status: "joined", groupName: `${TAG} A` } });
    expect((await profile(TG.noGroup))?.groupId).toBe(groupId);
  });

  it("ota-ona, xodim va bloklangan hisob: tushunarli rad, hisobi o'zgarmaydi", async () => {
    await prisma.user.create({ data: { telegramId: BigInt(TG.parent), firstName: "Ota", role: "PARENT" } });
    expect(await open(TG.parent)).toEqual({ status: "parent" });
    expect(await prisma.user.findUnique({ where: { telegramId: BigInt(TG.parent) }, include: { student: true } })).toMatchObject({
      role: "PARENT",
      student: null,
    });
    expect(await internal("join-group", { code, from: { id: TG.owner, first_name: "Ega", username: OWNER } })).toEqual({ status: "staff" });
    await prisma.user.create({
      data: { telegramId: BigInt(TG.blocked), firstName: "Begona", isBlocked: true, student: { create: { parentLinkCode: "E2ETAK01" } } },
    });
    expect(await open(TG.blocked)).toEqual({ status: "blocked" });
  });

  it("ikki marta bosish va ikki marta raqam ulashish: natija bir xil, yozuv bitta", async () => {
    await add("Ikki", "90 125 00 05", groupId);
    expect(await open(TG.twice)).toEqual(await open(TG.twice));
    const both = await Promise.all([share(TG.twice, "998901250005"), share(TG.twice, "998901250005")]);
    expect(both.some((r) => r.join?.status === "joined")).toBe(true);
    expect(await profile(TG.twice)).toMatchObject({ groupId, user: { firstName: `${TAG}Ikki` } });
    expect(await prisma.user.count({ where: { phone: { endsWith: "901250005" } } })).toBe(1);
    expect(await open(TG.twice)).toEqual({ status: "already", groupName: `${TAG} A` });
  });

  it("ustoz avval guruhsiz qoldirgan o'quvchi navbatda chiqmaydi: ustozga xabar boradi, takror ulashsa bormaydi", async () => {
    await login(app, TG.online, "Online", undefined, { withParent: false, paid: false });
    await req("POST", `/admin/students/${(await profile(TG.online))?.id}/accept`, { groupId: null });
    expect(await open(TG.online)).toMatchObject({ status: "ask_phone" });
    expect(await share(TG.online, "998901250006")).toMatchObject({ join: { status: "review" } });
    expect(await share(TG.online, "998901250006")).toEqual({ status: "saved" });
    expect(await ownerMessages("havolasini bosdi")).toHaveLength(1);
    expect((await profile(TG.online))?.groupId).toBeNull();
  });

  it("raqam ikki yozuvda bor yoki davlat kodi boshqa: avto tasdiqlanmaydi", async () => {
    await add("Egizak", "90 125 00 07", groupId);
    await prisma.user.create({ data: { firstName: `${TAG}Egizak2`, phone: "+998901250007", student: { create: { parentLinkCode: "E2ETAK02", groupId } } } });
    await open(TG.twin);
    expect(await share(TG.twin, "998901250007")).toMatchObject({ status: "saved", join: { status: "review" } });
    await add("Chet", "90 125 00 08", groupId);
    await open(TG.foreign);
    expect(await share(TG.foreign, "+77901250008")).toMatchObject({ status: "saved", join: { status: "review" } });
  });

  it("raqam Telegram'ga ulangan boshqa o'quvchida ham bor: avto tasdiqlanmaydi", async () => {
    await add("Uka", "90 125 00 10", groupId);
    await prisma.user.create({
      data: { telegramId: BigInt(TG.siblingLinked), firstName: `${TAG}Aka`, phone: "+998901250010", student: { create: { parentLinkCode: "E2ETAK03" } } },
    });
    await open(TG.sibling);
    expect(await share(TG.sibling, "998901250010")).toMatchObject({ status: "saved", join: { status: "review" } });
    expect((await profile(TG.sibling))?.groupId).toBeNull();
  });

  it("o'qishni tugatgan o'quvchi havola bilan guruhga o'zi qaytmaydi: ustozga xabar boradi", async () => {
    const { studentId } = await add("Tugatgan", "90 125 00 11", null);
    await prisma.studentProfile.update({ where: { id: studentId }, data: { finishedAt: new Date(), finishedGroupId: groupId } });
    await open(TG.finished);
    expect(await share(TG.finished, "998901250011")).toMatchObject({ status: "merged", join: { status: "review" } });
    const sp = await profile(TG.finished);
    expect(sp).toMatchObject({ groupId: null, finishedGroupId: groupId, invitedGroupId: null });
    expect(sp?.finishedAt).not.toBeNull();
    expect(await ownerMessages(`${TAG}Tugatgan Karimov</b> «`)).toHaveLength(1);
  });

  it("raqam ulashguncha havola o'chirilsa: guruhsiz yozuv guruhga tushmaydi", async () => {
    await add("Kechikkan", "90 125 00 09", null);
    await open(TG.waiting);
    await req("DELETE", `/admin/groups/${groupId}/invite`);
    await share(TG.waiting, "998901250009");
    expect((await profile(TG.waiting))?.groupId).toBeNull();
    code = codeOf((await req("POST", `/admin/groups/${groupId}/invite`)).json().inviteUrl);
  });

  it("avval ota-ona havolasini ochgan o'quvchi: raqami endi guruh havolasi bo'yicha ko'riladi", async () => {
    await login(app, TG.parentFirst, "Talaba", undefined, { withParent: false, accepted: false, paid: false });
    await prisma.pendingParent.create({ data: { telegramId: BigInt(TG.parentFirst), code: "ABCDEF12" } });
    expect(await open(TG.parentFirst)).toMatchObject({ status: "ask_phone" });
    expect(await internal("parent-pending/take", { telegramId: TG.parentFirst })).toEqual({ code: null });
  });
});
