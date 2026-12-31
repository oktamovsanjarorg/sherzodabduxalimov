import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { addDays, tashkentToday } from "@onatili/shared";
import { internalKey } from "@onatili/shared/server";
import { Queue } from "bullmq";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { askTime, runAbsenceAsks } from "../src/absence/ask-runner";
import { redisConnection } from "../src/media/queue";
import { NOTIFY_QUEUE, type NotifyJob } from "../src/notify/notify.service";
import { BOT_TOKEN, OWNER, createApp, login, parentTgId } from "./helpers";

const prisma = new PrismaClient();
const TG = { owner: 900000901, a: 900000902, b: 900000903, dad: 900000904, stranger: 900000905 };
const ALL = [...Object.values(TG).map(BigInt), ...Object.values(TG).map(parentTgId)];
const GROUP = "E2E nega guruh";
const queue = new Queue<NotifyJob>(NOTIFY_QUEUE, { prefix: "onatili-e2e", connection: redisConnection(process.env.REDIS_URL ?? "redis://localhost:6381") });
const today = tashkentToday();
const col = (ymd: string) => new Date(`${ymd}T00:00:00Z`);
/** Toshkent vaqti: savol soati haqiqiy soatga bog'liq bo'lmasin */
const at = (ymd: string, hhmm: string) => new Date(`${ymd}T${hhmm}:00+05:00`);

async function cleanup() {
  await prisma.user.deleteMany({ where: { telegramId: { in: ALL } } });
  await prisma.group.deleteMany({ where: { name: GROUP } });
  await queue.obliterate({ force: true });
}

describe("«Nega kelmadi?» (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  let A: Awaited<ReturnType<typeof login>>;
  let groupId: string;
  let sa: string;
  let sb: string;
  const MOM = Number(parentTgId(TG.a));

  const req = (method: "GET" | "POST" | "PUT" | "DELETE", url: string, payload?: object, headers = H) =>
    app.inject({ method, url: `/api${url}`, headers, payload });
  const internal = async (path: string, payload: object) =>
    (await app.inject({ method: "POST", url: `/api/internal/${path}`, headers: { "x-internal-key": internalKey(BOT_TOKEN) }, payload })).json();
  const mark = (status: "PRESENT" | "ABSENT", extra: object = {}, date = today, studentId = sa) =>
    req("PUT", `/admin/groups/${groupId}/attendance`, { date, items: [{ studentId, status, ...extra }] });
  const notify = async (date = today) => (await req("POST", `/admin/groups/${groupId}/attendance/notify`, { date })).json();
  const row = async (studentId = sa, date = today) =>
    (await req("GET", `/admin/groups/${groupId}/attendance?date=${date}`))
      .json()
      .rows.find((r: { student: { studentId: string } }) => r.student.studentId === studentId);
  const rec = (studentId = sa, date = today) => prisma.attendance.findUniqueOrThrow({ where: { studentId_date: { studentId, date: col(date) } } });
  const jobs = async () => (await queue.getJobs(["waiting", "delayed", "prioritized"])).map((j) => j.data);
  /** Worker'ning bir daqiqalik ishi; faqat shu testning xabarlari qaytadi */
  const tick = async (now: Date) => {
    const out: NotifyJob[] = [];
    await runAbsenceAsks(prisma, async (l) => out.push(...l.map((j) => j.data)), now);
    return out;
  };
  /** Belgilangan payt haqiqiy soatga bog'liq: savol vaqtini kunduzga qo'yamiz */
  const due = (hhmm = "15:00", date = today) => prisma.attendance.updateMany({ where: { groupId, askAt: { not: null } }, data: { askAt: at(date, hhmm) } });
  const answer = (telegramId: number, attendanceId: string, kind: string) => internal("absence-answer", { telegramId, attendanceId, kind });

  beforeAll(async () => {
    await cleanup();
    app = await createApp();
    H = (await login(app, TG.owner, "Ega", OWNER)).headers;
    A = await login(app, TG.a, "Malika");
    const B = await login(app, TG.b, "Jasur");
    await login(app, TG.stranger, "Begona");
    sa = (await prisma.studentProfile.findUniqueOrThrow({ where: { userId: A.userId } })).id;
    sb = (await prisma.studentProfile.findUniqueOrThrow({ where: { userId: B.userId } })).id;
    groupId = (await req("POST", "/admin/groups", { name: GROUP })).json().id;
    await req("POST", `/admin/groups/${groupId}/students`, { studentIds: [sa, sb] });
    await prisma.parentLink.updateMany({ where: { studentId: sa }, data: { relation: "ona" } });
    await prisma.user.create({
      data: {
        telegramId: BigInt(TG.dad),
        firstName: "Dada",
        role: "PARENT",
        parentLinks: { create: { studentId: sa, status: "APPROVED", relation: "Otasi" } },
      },
    });
  });
  beforeEach(async () => {
    await prisma.attendance.deleteMany({ where: { groupId } });
    await prisma.absenceNotice.deleteMany({ where: { studentId: { in: [sa, sb] } } });
    await queue.obliterate({ force: true });
  });
  afterAll(async () => {
    await cleanup();
    await queue.close();
    await prisma.$disconnect();
    await app?.close();
  });

  it("savol 5 daqiqadan keyin, kechasi bo'lsa ertalab 08:00 da", () => {
    expect(askTime(at("2026-12-26", "15:00").getTime())).toEqual(at("2026-12-26", "15:05"));
    expect(askTime(at("2026-12-26", "20:57").getTime())).toEqual(at("2026-12-27", "08:00"));
    expect(askTime(at("2026-12-26", "02:00").getTime())).toEqual(at("2026-12-26", "08:00"));
  });

  it("ota-onalar va o'quvchiga bitta savol; ustoz yozgan sabab olinmaydi; darhol hech narsa ketmaydi", async () => {
    await mark("ABSENT", { note: "Kasal" });
    expect(await notify()).toEqual({ notified: 0, students: 0, withoutParent: 0, asking: 1 });
    expect(await jobs()).toHaveLength(0);
    expect((await row()).note).toBeNull();
    await due();
    expect(await tick(at(today, "14:59"))).toHaveLength(0);
    const sent = await tick(at(today, "15:01"));
    expect(sent.map((j) => j.chatId).sort()).toEqual([String(TG.a), String(TG.dad), String(MOM)].sort());
    expect(sent.find((j) => j.chatId === String(MOM))?.text).toBe(`<b>Malika</b> bugun <b>${GROUP}</b> darsiga kelmadi. Nega kelmadi?`);
    expect(sent.find((j) => j.chatId === String(TG.a))?.text).toBe(`Siz bugun <b>${GROUP}</b> darsiga kelmadingiz. Nega?`);
    expect(sent[0].keyboard?.[0].map((b) => b.text)).toEqual(["Kasal", "Oilaviy sabab", "Boshqa"]);
    for (const b of sent[0].keyboard?.[0] ?? []) expect(Buffer.byteLength(b.data)).toBeLessThanOrEqual(64);
    expect(await tick(at(today, "15:05"))).toHaveLength(0);
    // Qayta saqlash savolni takrorlamaydi
    expect((await mark("ABSENT")).json().changed).toBe(0);
    expect((await notify()).notified).toBe(0);
  });

  it("adashib bosilib darrov tuzatilsa hech qanday «kelmadi» ketmaydi", async () => {
    await mark("ABSENT");
    await mark("PRESENT");
    await notify();
    const j = await jobs();
    expect(j).toHaveLength(2);
    expect(j.every((x) => x.text.includes("darsga keldi") && !x.text.includes("Tuzatish"))).toBe(true);
    expect(await tick(at(today, "20:00"))).toHaveLength(0);

    // «Keldi» aytilgandan keyin adashib bosilib qaytarilsa: takroriy xabar ham yo'q
    await queue.obliterate({ force: true });
    await mark("ABSENT");
    await mark("PRESENT");
    expect((await notify()).notified).toBe(0);
    expect(await jobs()).toHaveLength(0);
  });

  it("savol ketgandan keyin tuzatilsa ota-ona va o'quvchiga «Tuzatish», eski tugma javob olmaydi", async () => {
    await mark("ABSENT");
    await due();
    await tick(at(today, "15:01"));
    await mark("PRESENT");
    await notify();
    const j = await jobs();
    expect(j.map((x) => x.chatId).sort()).toEqual([String(TG.a), String(TG.dad), String(MOM)].sort());
    expect(j.every((x) => x.text.includes("Tuzatish") && x.text.includes("darsga keldi"))).toBe(true);
    expect((await notify()).notified).toBe(0);
    expect(await answer(MOM, (await rec()).id, "SICK")).toEqual({ status: "came" });
  });

  it("eski kun va kechasi: so'ralmaydi", async () => {
    await mark("ABSENT", {}, addDays(today, -1));
    expect((await rec(sa, addDays(today, -1))).askAt).toBeNull();
    expect((await notify(addDays(today, -1))).notified).toBe(0);
    await mark("ABSENT");
    await due("20:50");
    expect(await tick(at(today, "21:30"))).toHaveLength(0);
    const morning = await tick(at(addDays(today, 1), "08:01"));
    expect(morning.find((j) => j.chatId === String(MOM))?.text).toContain("kecha");
  });

  it("bittasi javob bersa, qolganidan so'ralmaydi; ustoz va ilovada ko'rinadi", async () => {
    await mark("ABSENT");
    await due();
    await tick(at(today, "15:01"));
    const { id } = await rec();
    expect(await answer(TG.stranger, id, "SICK")).toEqual({ status: "denied" });
    expect(await answer(MOM, id, "SICK")).toEqual({ status: "saved", text: "Kasal" });
    expect(await answer(TG.dad, id, "FAMILY")).toEqual({ status: "already", text: "Kasal, onasi aytdi" });
    expect(await answer(TG.a, id, "OTHER")).toEqual({ status: "already", text: "Kasal, onasi aytdi" });
    expect(await tick(at(addDays(today, 1), "10:30"))).toHaveLength(0);
    const reason = { kind: "SICK", text: null, by: "MOTHER" };
    expect(await row()).toMatchObject({ status: "ABSENT", reason });
    expect((await req("GET", `/admin/students/${sa}`)).json().attendance.recent[0]).toMatchObject({ status: "ABSENT", reason });
    expect((await req("GET", "/me/attendance", undefined, A.headers)).json().records[0]).toMatchObject({ status: "ABSENT", reason });
  });

  it("javob bo'lmasa ertasi kuni 10:00 dan keyin faqat bir marta qayta so'raladi", async () => {
    await mark("ABSENT");
    await due();
    await tick(at(today, "15:01"));
    const next = addDays(today, 1);
    expect(await tick(at(today, "20:00"))).toHaveLength(0);
    expect(await tick(at(next, "09:59"))).toHaveLength(0);
    const again = await tick(at(next, "10:00"));
    expect(again).toHaveLength(3);
    expect(again.find((j) => j.chatId === String(TG.a))?.text).toBe(`Siz kecha <b>${GROUP}</b> darsiga kelmadingiz. Nega?`);
    expect(await tick(at(next, "10:01"))).toHaveLength(0);
    expect(await tick(at(addDays(today, 2), "11:00"))).toHaveLength(0);
  });

  it("«Boshqa»: keyingi matn sabab bo'ladi, undan keyingisi oddiy xabar", async () => {
    await mark("ABSENT");
    await due();
    await tick(at(today, "15:01"));
    const { id } = await rec();
    const write = (text: string, messageId: number) => internal("inbox", { telegramId: TG.a, messageId, text });
    expect(await answer(TG.a, id, "OTHER")).toEqual({ status: "write" });
    expect(await write("toʻyga ketdik", 1)).toEqual({ status: "reason", text: "Toʻyga ketdik" });
    expect((await row()).reason).toEqual({ kind: "OTHER", text: "toʻyga ketdik", by: "STUDENT" });
    expect((await write("Ertaga dars bormi?", 2)).status).toBe("ack");
    // Muddati o'tgan savolga yozilgani sabab emas
    await prisma.attendance.update({ where: { id }, data: { reasonAt: null, reasonKind: null, reasonBy: null, reasonText: null } });
    await answer(TG.a, id, "OTHER");
    await prisma.absencePrompt.updateMany({ where: { telegramId: BigInt(TG.a) }, data: { createdAt: new Date(Date.now() - 3 * 3600_000) } });
    expect((await write("Salom", 3)).status).toBe("ok");
    expect((await rec()).reasonAt).toBeNull();
  });

  it("oldindan aytilgan: davomatda «Sababli», savol bormaydi, ota-onaga sababi bilan aytiladi", async () => {
    const mom = await login(app, MOM, "Ota");
    const tell = (payload: object, headers = A.headers) => req("POST", "/me/absence", payload, headers);
    expect((await tell({ date: today, kind: "OTHER" })).statusCode).toBe(400);
    expect((await tell({ date: addDays(today, -1), kind: "SICK" })).statusCode).toBe(400);
    expect((await tell({ date: today, kind: "SICK", studentId: sb }, mom.headers)).statusCode).toBe(404);
    const told = await tell({ date: today, kind: "OTHER", text: "shamollab qoldi", studentId: sa }, mom.headers);
    expect(told.json().absence.notices).toMatchObject([{ date: today, kind: "OTHER", text: "shamollab qoldi", by: "MOTHER", canCancel: true }]);
    expect(told.json().absence.days).not.toContain(today);
    // O'quvchi onasi aytganini o'zgartira olmaydi
    const seen = (await req("GET", "/me/today", undefined, A.headers)).json().absence.notices[0];
    expect(seen.canCancel).toBe(false);
    expect((await req("DELETE", `/me/absence/${seen.id}`, undefined, A.headers)).statusCode).toBe(409);
    expect((await tell({ date: today, kind: "SICK" })).statusCode).toBe(409);

    expect(await row()).toMatchObject({ status: null, reason: { text: "shamollab qoldi" } });
    await mark("ABSENT");
    expect(await row()).toMatchObject({ status: "EXCUSED", reason: { kind: "OTHER", by: "MOTHER" } });
    expect((await rec()).askAt).toBeNull();
    expect((await notify()).students).toBe(1);
    expect((await jobs())[0].text).toContain("Sababi: Shamollab qoldi (oldindan aytilgan)");
    expect(await tick(at(today, "20:00"))).toHaveLength(0);
    // Davomat olingach bekor qilib bo'lmaydi
    expect((await req("DELETE", `/me/absence/${seen.id}`, undefined, mom.headers)).statusCode).toBe(409);
    expect((await req("GET", `/me/children/${sa}`, undefined, mom.headers)).json().absence.notices).toEqual([]);
  });

  it("oldindan aytilganini bekor qilsa, kelmagan kuni odatdagidek so'raladi", async () => {
    const id = (await req("POST", "/me/absence", { date: today, kind: "SICK" }, A.headers)).json().absence.notices[0].id;
    const r = await req("DELETE", `/me/absence/${id}`, undefined, A.headers);
    expect(r.json().absence.notices).toEqual([]);
    await mark("ABSENT");
    expect((await rec()).status).toBe("ABSENT");
    expect((await rec()).askAt).not.toBeNull();
  });

  const yesterday = addDays(today, -1);
  const sentAt = (date: string) => due("15:00", date).then(() => tick(at(today, "15:01")));

  it("kechagi «keldi» → «kelmadi» tuzatilsa, ota-onaga odatdagi xabar bir marta boradi", async () => {
    await mark("PRESENT", {}, yesterday);
    await notify(yesterday);
    await mark("ABSENT", {}, yesterday);
    const first = await sentAt(yesterday);
    expect(first.filter((j) => j.chatId === String(MOM))).toMatchObject([{ text: expect.stringContaining("kecha") }]);
    // Yana «keldi» deb, ota-onaga aytmasdan qaytarildi: ikkinchi marta yuborilmaydi
    await mark("PRESENT", {}, yesterday);
    await mark("ABSENT", {}, yesterday);
    expect((await rec(sa, yesterday)).askAt).toBeNull();
    expect((await rec(sa, yesterday)).askedAt).not.toBeNull();
  });

  it("undan eski kun tuzatilsa yoki kechagi kun birinchi marta to'ldirilsa, hech kim bezovta qilinmaydi", async () => {
    const old = addDays(today, -2);
    await mark("PRESENT", {}, old);
    await mark("ABSENT", {}, old);
    expect((await rec(sa, old)).askAt).toBeNull();
    await mark("ABSENT", {}, yesterday, sb);
    expect((await rec(sb, yesterday)).askAt).toBeNull();
  });
});
