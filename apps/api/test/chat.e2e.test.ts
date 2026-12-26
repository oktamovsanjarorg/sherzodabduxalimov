import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { internalKey } from "@onatili/shared/server";
import { Queue } from "bullmq";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { redisConnection } from "../src/media/queue";
import { logNotifyFailure, logNotifyJob } from "../src/notify/chat-log";
import { NOTIFY_QUEUE, type NotifyJob } from "../src/notify/notify.service";
import { BOT_TOKEN, OWNER, createApp, login, parentTgId } from "./helpers";

const prisma = new PrismaClient();
const TG = { owner: 900000801, student: 900000802, stranger: 900000803, sibling: 900000804 };
const ALL = [...Object.values(TG).map(BigInt), ...Object.values(TG).map(parentTgId)];
const queue = new Queue<NotifyJob>(NOTIFY_QUEUE, { prefix: "onatili-e2e", connection: redisConnection(process.env.REDIS_URL ?? "redis://localhost:6381") });

async function cleanup() {
  await prisma.staffNotice.deleteMany({ where: { kind: "msg", chatId: BigInt(TG.owner) } });
  await prisma.user.deleteMany({ where: { telegramId: { in: ALL } } });
  await queue.obliterate({ force: true });
}
const jobs = async () => (await queue.getJobs(["waiting", "delayed", "prioritized"])).map((j) => j.data);

describe("Yozishma: ota-ona ↔ ustoz (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  let P: Record<string, string>;
  const parentTg = Number(parentTgId(TG.student));
  const req = (method: "GET" | "POST", url: string, payload?: object, headers = H) => app.inject({ method, url: `/api${url}`, headers, payload });
  const inbox = (payload: object) => app.inject({ method: "POST", url: "/api/internal/inbox", headers: { "x-internal-key": internalKey(BOT_TOKEN) }, payload });

  beforeAll(async () => {
    await cleanup();
    app = await createApp();
    H = (await login(app, TG.owner, "Ustoz", OWNER)).headers;
    await login(app, TG.student, "Aziz", "aziz_chat");
    P = (await login(app, parentTg, "Ota")).headers;
  });
  afterAll(async () => {
    await cleanup();
    await queue.close();
    await prisma.$disconnect();
    await app?.close();
  });

  it("ota-ona botga yozadi: saqlanadi, ustozga karta boradi, birinchi xabarga «yetkazildi»", async () => {
    await queue.obliterate({ force: true });
    const r = (await inbox({ telegramId: parentTg, messageId: 10, text: "Assalomu alaykum, Aziz <bugun> kelmaydi" })).json();
    expect(r.status).toBe("ack");
    const card = (await jobs()).find((j) => j.chatId === String(TG.owner))!;
    expect(card.notice).toMatchObject({ kind: "msg" });
    expect(card.text).toContain("ota-ona");
    expect(card.text).toContain("Farzandi: Aziz");
    expect(card.text).toContain("&lt;bugun&gt;");
    // Ikkinchi xabar: yana «yetkazildi» deyilmaydi. Rasm asl xabardan nusxalanadi
    const r2 = (await inbox({ telegramId: parentTg, messageId: 11, text: "chek", media: { kind: "photo", fileId: "AgAD" } })).json();
    expect(r2.status).toBe("ok");
    const photo = (await jobs()).find((j) => j.extra?.copy)!;
    expect(photo.extra?.copy).toEqual({ fromChatId: String(parentTg), messageId: 11 });

    const threads = (await req("GET", "/admin/chat")).json();
    expect(threads[0]).toMatchObject({ name: "Ota", role: "PARENT", waiting: 2, lastText: "chek" });
    expect((await req("GET", "/admin/dashboard")).json().waitingMessages).toBe(1);
  });

  it("ikki farzandli ota-ona chek rasmini yuboradi: ustozga ikkala ism bilan boradi, to'lov o'zi belgilanmaydi", async () => {
    await queue.obliterate({ force: true });
    const second = await login(app, TG.sibling, "Barno", "barno_chat", { paid: false });
    const parent = await prisma.user.findUniqueOrThrow({ where: { telegramId: BigInt(parentTg) } });
    const sp = await prisma.studentProfile.findUniqueOrThrow({ where: { userId: second.userId } });
    await prisma.parentLink.create({ data: { parentId: parent.id, studentId: sp.id, status: "APPROVED" } });
    // Izohsiz rasm: Toʻlov sahifasidagi «chek rasmini Telegramdagi botga yuboring»
    const r = (await inbox({ telegramId: parentTg, messageId: 12, media: { kind: "photo", fileId: "CHEK" } })).json();
    expect(r.status).toBe("ok");
    const card = (await jobs()).find((j) => j.chatId === String(TG.owner))!;
    expect(card.text).toMatch(/Farzandi: .*Aziz/);
    expect(card.text).toContain("Barno");
    expect(card.extra?.copy).toEqual({ fromChatId: String(parentTg), messageId: 12 });
    const thread = (await req("GET", `/admin/chat/${parent.id}`)).json();
    expect(thread.messages.at(-1)).toMatchObject({ direction: "IN", mediaKind: "photo", text: null });
    // Qaysi farzand uchunligi noma'lum: «To'ladi»ni ustoz o'zi belgilaydi
    expect(await prisma.payment.count({ where: { user: { OR: [{ id: parent.id }, { telegramId: BigInt(TG.sibling) }] }, isGroupFee: true } })).toBe(0);
    expect(await prisma.offlinePayment.count({ where: { studentId: sp.id } })).toBe(0);
    await prisma.chatMessage.deleteMany({ where: { userId: parent.id, mediaFileId: "CHEK" } });
    await prisma.parentLink.deleteMany({ where: { studentId: sp.id, parentId: parent.id } });
  });

  it("ustoz kartaga Reply qiladi: javob ota-onaga ketadi, suhbat «javob berildi»", async () => {
    const notice = await prisma.chatMessage.findFirstOrThrow({ where: { text: { startsWith: "Assalomu" }, user: { telegramId: BigInt(parentTg) } } });
    await prisma.staffNotice.create({ data: { kind: "msg", refId: notice.id, chatId: BigInt(TG.owner), messageId: 500 } });
    await queue.obliterate({ force: true });
    // Boshqa xabarga Reply: yozishma emas
    expect((await inbox({ telegramId: TG.owner, messageId: 20, text: "x", replyTo: 499 })).json().status).toBe("skip");
    const r = (await inbox({ telegramId: TG.owner, messageId: 21, text: "Xo'p, rahmat", replyTo: 500 })).json();
    expect(r).toEqual({ status: "sent", name: "Ota" });
    const [toParent] = await jobs();
    expect(toParent).toMatchObject({ chatId: String(parentTg) });
    expect(toParent!.text).toContain("Ustoz javobi");
    expect(toParent!.text).toContain("Xo'p, rahmat");
    expect((await req("GET", "/admin/dashboard")).json().waitingMessages).toBe(0);

    // Mini App: ota-ona yozishmani ko'radi va o'zi ham yozadi
    const mine = (await req("GET", "/me/chat", undefined, P)).json();
    expect(mine.messages.map((m: { direction: string }) => m.direction)).toEqual(["IN", "IN", "OUT"]);
    expect(mine.messages[2]).toMatchObject({ authorName: "Ustoz", text: "Xo'p, rahmat" });
    const sent = (await req("POST", "/me/chat", { text: "Yana bir savol" }, P)).json();
    expect(sent.messages.at(-1)).toMatchObject({ direction: "IN", via: "app" });
    expect((await req("POST", "/me/chat", { text: "  " }, P)).statusCode).toBe(400);
  });

  it("admin paneldan javob va «javob shart emas»; xodim o'ziga yozolmaydi", async () => {
    const parent = await prisma.user.findUniqueOrThrow({ where: { telegramId: BigInt(parentTg) } });
    const t = (await req("POST", `/admin/chat/${parent.id}/reply`, { text: "Ertaga kuting" })).json();
    expect(t.messages.at(-1)).toMatchObject({ direction: "OUT", via: "admin", authorName: "Ustoz" });
    await req("POST", "/me/chat", { text: "Rahmat" }, P);
    expect((await req("GET", "/admin/chat")).json()[0].waiting).toBe(1);
    await req("POST", `/admin/chat/${parent.id}/handled`);
    expect((await req("GET", "/admin/chat")).json()[0].waiting).toBe(0);
    expect((await req("POST", "/me/chat", { text: "salom" })).statusCode).toBe(403);
  });

  it("bot ko'zgusi: bot xabarlari va amallar yozishmada, javob kutmaydi; ota-onaning o'ziga ko'rinmaydi", async () => {
    const log = (payload: object) =>
      app.inject({ method: "POST", url: "/api/internal/chat-log", headers: { "x-internal-key": internalKey(BOT_TOKEN) }, payload });
    expect((await log({ telegramId: parentTg, direction: "IN", text: "/start" })).json()).toEqual({ ok: true });
    expect((await log({ telegramId: parentTg, direction: "OUT", text: "Assalomu alaykum, Ota!" })).json()).toEqual({ ok: true });
    // Ustozning o'z chati yozilmaydi
    expect((await log({ telegramId: TG.owner, direction: "OUT", text: "karta" })).json()).toEqual({ ok: false });
    const parent = await prisma.user.findUniqueOrThrow({ where: { telegramId: BigInt(parentTg) } });
    const t = (await req("GET", `/admin/chat/${parent.id}`)).json();
    expect(t.messages.slice(-2).map((m: { via: string; direction: string }) => `${m.via}:${m.direction}`)).toEqual(["system:IN", "system:OUT"]);
    expect((await req("GET", "/admin/chat?filter=waiting")).json()).toEqual([]);
    // Ro'yxatda bot xabari emas, odam yozgan oxirgi xabar
    expect((await req("GET", "/admin/chat")).json()[0].lastText).toBe("Rahmat");
    expect((await req("GET", "/me/chat", undefined, P)).json().messages.some((m: { via: string }) => m.via === "system")).toBe(false);

    // Worker: navbatdan yuborilgan davomat xabari ham yoziladi; ustoz javobi (chatLogged) va kartalar qayta yozilmaydi
    await logNotifyJob(prisma, { chatId: String(parentTg), text: "✅ <b>Aziz</b> darsga keldi", button: { text: "Ilovada ko'rish", webAppUrl: "https://x" } });
    await logNotifyJob(prisma, { chatId: String(parentTg), text: "javob", chatLogged: true });
    const after = (await req("GET", `/admin/chat/${parent.id}`)).json().messages;
    expect(after.at(-1)).toMatchObject({ via: "system", direction: "OUT", text: "✅ Aziz darsga keldi\n[Ilovada ko'rish]" });
  });

  it("yangi xabar: odamni ism yoki farzand ismi bo'yicha topish (xodimlar chiqmaydi)", async () => {
    const byChild = (await req("GET", "/admin/chat/people?q=Aziz")).json();
    expect(byChild.map((p: { name: string; role: string }) => `${p.name}:${p.role}`)).toEqual(expect.arrayContaining(["Ota:PARENT", "Aziz:STUDENT"]));
    expect((await req("GET", "/admin/chat/people?q=Ustoz")).json()).toEqual([]);
  });

  it("Telegram ko'rinishi: o'quvchining ilovadagi ishlari va muammolar chatda; «Muammolar» filtri", async () => {
    const student = await prisma.user.findUniqueOrThrow({ where: { telegramId: BigInt(TG.student) } });
    await prisma.essay.create({ data: { userId: student.id, prompt: "Vatan", text: "...", status: "AI_FAILED" } });
    const t = (await req("GET", `/admin/chat/${student.id}`)).json();
    const texts = t.messages.map((m: { text: string }) => m.text);
    expect(texts).toEqual(expect.arrayContaining(["📝 Esse yubordi: «Vatan»", "⚠️ Esse AI tekshiruvida xato: «Vatan»", "👋 Botga kirdi"]));
    expect(t.messages.find((m: { text: string }) => m.text.startsWith("⚠️"))).toMatchObject({ via: "event", problem: true });
    // Yozmagan bo'lsa ham ilovada faol o'quvchi ro'yxatda bor; muammo belgisi bilan
    const all = (await req("GET", "/admin/chat")).json();
    expect(all.find((r: { userId: string }) => r.userId === student.id)).toMatchObject({ problem: true, lastText: "📝 Esse yubordi" });
    expect((await req("GET", "/admin/chat?filter=problems")).json().map((r: { userId: string }) => r.userId)).toContain(student.id);

    // Worker: Telegram rad etdi (botni bloklagan) — ota-ona chatida qizil belgi
    await logNotifyFailure(prisma, { chatId: String(parentTg), text: "Davomat" }, 403);
    const parent = await prisma.user.findUniqueOrThrow({ where: { telegramId: BigInt(parentTg) } });
    const pm = (await req("GET", `/admin/chat/${parent.id}`)).json().messages.at(-1);
    expect(pm).toMatchObject({ via: "system", problem: true });
    expect(pm.text).toContain("botni bloklagan");
    // Botning «hozir bo'lmadi» javobi ham muammo
    await app.inject({
      method: "POST",
      url: "/api/internal/chat-log",
      headers: { "x-internal-key": internalKey(BOT_TOKEN) },
      payload: { telegramId: parentTg, direction: "OUT", text: "Hozir saqlab bo'lmadi, birozdan keyin qayta urinib ko'ring." },
    });
    expect((await req("GET", `/admin/chat/${parent.id}`)).json().messages.at(-1).problem).toBe(true);
  });

  it("papkalar va filtr: o'quvchilar, ota-onalar, guruh, belgi; ism yonidagi yozuv", async () => {
    const list = async (query: string, headers = H) =>
      (await req("GET", `/admin/chat?${query}`, undefined, headers)).json().map((r: { name: string; note: string | null }) => `${r.name}: ${r.note}`);
    const sp = await prisma.studentProfile.findFirstOrThrow({ where: { user: { telegramId: BigInt(TG.student) } } });
    const group = await prisma.group.create({ data: { name: "E2E-chat guruh", students: { connect: { id: sp.id } } } });
    await prisma.studentContact.create({ data: { studentId: sp.id, relation: "Onasi", phone: "901112233" } });
    await prisma.parentLink.updateMany({ where: { studentId: sp.id }, data: { phone: "998901112233", relation: null } });
    expect(await list("folder=students&q=Aziz")).toEqual(["Aziz: E2E-chat guruh"]);
    expect(await list("folder=parents&q=Aziz")).toEqual(["Ota: Azizning onasi"]);
    expect((await list(`group=${group.id}`)).sort()).toEqual(["Aziz: E2E-chat guruh", "Ota: Azizning onasi"]);
    expect(await list(`group=${group.id}&tags=NO_PARENT`)).toEqual([]);
    expect(await list(`group=${group.id}&folder=students&problems=1`)).toEqual(["Aziz: E2E-chat guruh"]);
    await prisma.group.delete({ where: { id: group.id } });
  });

  it("hammaga ketgan bot xabari ro'yxatni aralashtirmaydi: tartib odam yozgan vaqt bo'yicha", async () => {
    const at = (min: number) => new Date(Date.now() + min * 60_000);
    const [student, parent] = await Promise.all([TG.student, parentTg].map((id) => prisma.user.findUniqueOrThrow({ where: { telegramId: BigInt(id) } })));
    await prisma.chatMessage.create({ data: { userId: student!.id, direction: "IN", via: "bot", text: "Ustoz, savolim bor", createdAt: at(1) } });
    await prisma.chatMessage.create({ data: { userId: parent!.id, direction: "OUT", via: "system", text: "Eʼlon", createdAt: at(2) } });
    const rows = (await req("GET", "/admin/chat")).json();
    expect(rows[0]).toMatchObject({ name: "Aziz", waiting: 1, lastText: "Ustoz, savolim bor" });
    expect((await req("GET", "/admin/chat?folder=waiting")).json()).toHaveLength(1);
  });

  it("stiker qabul qilinmaydi; botga kirmagan odam — skip", async () => {
    expect((await inbox({ telegramId: parentTg, messageId: 30, unsupported: true })).json().status).toBe("unsupported");
    expect((await inbox({ telegramId: TG.stranger, messageId: 31, text: "salom" })).json().status).toBe("skip");
  });
});
