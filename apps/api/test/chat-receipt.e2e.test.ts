import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { addDays, type ChatReceiptView, currentMonth, defaultPeriodEnd, monthOfYmd, type ReceiptLine, tashkentToday } from "@onatili/shared";
import { internalKey } from "@onatili/shared/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { dateCol } from "../src/billing/offline-period";
import { BOT_TOKEN, OWNER, createApp, login, parentTgId } from "./helpers";

const prisma = new PrismaClient();
const TG = { owner: 900002701, dilnoza: 900002702, feruza: 900002703, other: 900002704, assistant: 900002705, online: 900002706 };
const ALL = [...Object.values(TG).map(BigInt), ...Object.values(TG).map(parentTgId)];
const TAG = "E2E-botchek";
const FEE = 500_000;
const today = tashkentToday();
const start = addDays(today, -12);
const month = monthOfYmd(start);

async function cleanup() {
  await prisma.user.deleteMany({ where: { telegramId: { in: ALL } } });
  await prisma.group.deleteMany({ where: { name: { startsWith: TAG } } });
}

describe("Botga yuborilgan chek → Toʻlovlar (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  let groupId: string;
  let parentId: string;
  const id: Record<"dilnoza" | "feruza" | "other", string> = { dilnoza: "", feruza: "", other: "" };
  const parentTg = Number(parentTgId(TG.dilnoza));
  let messageId = 100;

  const req = (method: "GET" | "POST", url: string, payload?: object, headers = H) => app.inject({ method, url: `/api${url}`, headers, payload });
  const send = (over: object = {}, telegramId = parentTg) =>
    app.inject({
      method: "POST",
      url: "/api/internal/inbox",
      headers: { "x-internal-key": internalKey(BOT_TOKEN) },
      payload: { telegramId, messageId: messageId++, media: { kind: "photo", fileId: "CHEK" }, ...over },
    });
  const list = async (status = "PENDING"): Promise<ChatReceiptView[]> => (await req("GET", `/admin/chat-receipts?status=${status}`)).json();
  const mine = async (status?: string) => (await list(status)).filter((r) => r.from.userId === parentId);
  const one = async () => {
    await send();
    const [r] = await mine();
    if (!r) throw new Error("Chek roʻyxatda yoʻq");
    return r;
  };
  const line = (studentId: string, amountUzs: number, over: Partial<ReceiptLine> = {}): ReceiptLine => ({
    studentId,
    kind: "PERIOD",
    month,
    start,
    end: defaultPeriodEnd(start),
    amountUzs,
    ...over,
  });
  const accept = (r: { id: string }, ...lines: ReceiptLine[]) => req("POST", `/admin/chat-receipts/${r.id}/accept`, { lines });
  const pays = () =>
    prisma.offlinePayment.findMany({
      where: { studentId: { in: Object.values(id) } },
      include: { parts: true },
      orderBy: [{ amountUzs: "desc" }, { createdAt: "asc" }],
    });

  beforeAll(async () => {
    await cleanup();
    app = await createApp();
    H = (await login(app, TG.owner, "Ega", OWNER)).headers;
    groupId = (await prisma.group.create({ data: { name: `${TAG} guruh`, monthlyFeeUzs: FEE } })).id;
    for (const [key, name] of [
      ["dilnoza", "Dilnoza"],
      ["feruza", "Feruza"],
      ["other", "Begona"],
    ] as const) {
      const { userId } = await login(app, TG[key], name, undefined, { paid: false });
      id[key] = (await prisma.studentProfile.update({ where: { userId }, data: { groupId, startedOn: dateCol(start) } })).id;
    }
    parentId = (await prisma.user.findUniqueOrThrow({ where: { telegramId: BigInt(parentTg) } })).id;
    await prisma.parentLink.updateMany({ where: { parentId }, data: { relation: "Onasi" } });
    await prisma.parentLink.create({ data: { parentId, studentId: id.feruza, status: "APPROVED", relation: "Onasi" } });
  });
  beforeEach(async () => {
    await prisma.offlinePayment.deleteMany({ where: { studentId: { in: Object.values(id) } } });
    await prisma.chatMessage.deleteMany({ where: { user: { telegramId: { in: ALL } } } });
  });
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
    await app?.close();
  });

  it("rasm Toʻlovlarga chiqadi, Xabarlarda ham qoladi; ovoz, matn va PDF chiqmaydi", async () => {
    const before = (await req("GET", "/admin/today")).json().todo.receipts as number;
    await send({ text: "Dekabr uchun" });
    await send({ media: { kind: "document", fileId: "RASM" }, image: true });
    await send({ media: { kind: "document", fileId: "PDF" }, image: false });
    await send({ media: { kind: "voice", fileId: "V" } });
    await send({ media: null, text: "Salom" });
    const [r, second, ...more] = await mine();
    expect(more).toEqual([]);
    expect(second).toBeDefined();
    expect(r).toMatchObject({ status: "PENDING", text: "Dekabr uchun", from: { note: "2 oʻquvchining onasi" } });
    expect(r?.students.map((s) => s.firstName)).toEqual(["Dilnoza", "Feruza"]);
    expect(r?.students[0]).toMatchObject({ owes: true, dues: [{ kind: "PERIOD", month, start, end: defaultPeriodEnd(start), amountUzs: FEE }] });
    expect((await req("GET", "/admin/today")).json().todo.receipts).toBe(before + 2);
    const chat = (await req("GET", `/admin/chat/${parentId}`)).json().messages as { via: string }[];
    expect(chat.filter((m) => m.via === "bot")).toHaveLength(5);
  });

  it("albom: nechta rasm boʻlsa ham bitta chek, rasmlari va izohi birga; yozilsa hammasi javob berilgan boʻladi", async () => {
    const before = (await req("GET", "/admin/today")).json().todo.receipts as number;
    const sent = await Promise.all(
      [1, 2, 3].map((n) => send({ albumId: "A1", media: { kind: "photo", fileId: `A${n}` }, text: n === 2 ? "Yanvar uchun" : null })),
    );
    expect(sent.map((x) => x.statusCode)).toEqual([200, 200, 200]);
    await send({ albumId: "A2" });
    const rows = await mine();
    expect(rows.map((r) => [r.photos, r.text])).toEqual([
      [3, "Yanvar uchun"],
      [1, null],
    ]);
    expect((await req("GET", "/admin/today")).json().todo.receipts).toBe(before + 2);
    // Hamma rasm Xabarlarda ham bor: birortasi yoʻqolmaydi
    expect(await prisma.chatMessage.count({ where: { userId: parentId, mediaKind: "photo" } })).toBe(4);
    expect((await req("GET", `/admin/chat-receipts/${rows[0]?.id}/image?n=3`)).json().message).toBe("Chek rasmi topilmadi");
    expect((await accept(rows[0] ?? { id: "" }, line(id.dilnoza, FEE))).statusCode).toBe(200);
    expect(await pays()).toHaveLength(1);
    expect(await prisma.chatMessage.count({ where: { userId: parentId, handledAt: null } })).toBe(1);
  });

  it("avval kelgan rasmlar va guruhsiz oʻquvchining rasmi chiqmaydi", async () => {
    await prisma.chatMessage.create({ data: { userId: parentId, direction: "IN", mediaKind: "photo", mediaFileId: "ESKI", via: "bot" } });
    expect(await mine()).toEqual([]);
    const { userId } = await login(app, TG.online, "Onlayn", undefined, { withParent: false });
    await send({}, TG.online);
    expect((await list()).some((x) => x.from.userId === userId)).toBe(false);
  });

  it("«Pul tushdi»: toʻlov yoziladi, chekka bogʻlanadi, ikki kishi bir vaqtda bossa ham bir marta", async () => {
    const r = await one();
    const all = await Promise.all([1, 2, 3, 4].map(() => accept(r, line(id.dilnoza, FEE))));
    expect(all.filter((x) => x.statusCode === 200 && !x.json().already)).toHaveLength(1);
    expect(all.every((x) => x.statusCode === 200 || x.statusCode === 409)).toBe(true);
    const [p, ...more] = await pays();
    expect(more).toEqual([]);
    expect(p).toMatchObject({ studentId: id.dilnoza, amountUzs: FEE, receiptKey: `chat:${r.id}`, note: "Chek (botdan)", rest: null });
    expect(p?.paidOn).toEqual(dateCol(today));
    expect(await mine()).toEqual([]);
    expect(await mine("ACCEPTED")).toMatchObject([{ id: r.id, reviewedBy: "Ega", payments: [{ name: "Dilnoza", month, amountUzs: FEE }] }]);
    // Yana bosildi: xato emas, lekin yangi pul ham yo'q
    expect((await accept(r, line(id.feruza, FEE))).json()).toEqual({ ok: true, already: true });
    expect(await pays()).toHaveLength(1);
    const msg = await prisma.chatMessage.findFirstOrThrow({ where: { userId: parentId } });
    expect(msg.handledAt).not.toBeNull();
  });

  it("ikki kishi bir vaqtda har xil farzandga bossa ham bitta chekdan bitta pul", async () => {
    const r = await one();
    const res = await Promise.all([accept(r, line(id.dilnoza, FEE)), accept(r, line(id.feruza, FEE))]);
    expect(res.filter((x) => x.statusCode === 200 && !x.json().already)).toHaveLength(1);
    expect(await pays()).toHaveLength(1);
  });

  it("ikki farzand uchun bitta chek: har biriga oʻz puli; kam boʻlsa «Qisman»", async () => {
    const r = await one();
    expect((await accept(r, line(id.dilnoza, FEE), line(id.feruza, 300_000))).statusCode).toBe(200);
    expect(await pays()).toMatchObject([
      { studentId: id.dilnoza, amountUzs: FEE, rest: null },
      { studentId: id.feruza, amountUzs: 300_000, priceUzs: FEE, rest: "WAIT" },
    ]);
    // Keyingi chek: Feruzaning qolgani birinchi taklif qilinadi
    const next = await one();
    const feruza = next.students.find((s) => s.studentId === id.feruza);
    expect(feruza?.dues[0]).toMatchObject({ kind: "REST", month, amountUzs: 200_000 });
    expect((await accept(next, line(id.feruza, 200_000, { kind: "REST" }))).statusCode).toBe(200);
    expect((await pays()).map((p) => [p.amountUzs, p.rest, p.parts.length])).toEqual([
      [FEE, null, 0],
      [FEE, null, 2],
    ]);
    // Birinchi chek qaytarilsa faqat uning puli olinadi, ikkinchisiniki qoladi
    expect((await req("POST", `/admin/chat-receipts/${r.id}/undo`)).statusCode).toBe(200);
    expect(await pays()).toMatchObject([{ studentId: id.feruza, amountUzs: 200_000, receiptKey: `chat:${next.id}` }]);
    expect((await mine()).map((x) => x.id)).toEqual([r.id]);
  });

  it("farzandlardan birining oyi allaqachon toʻlangan: hech biri yozilmaydi, chek kutib turadi", async () => {
    const r = await one();
    await prisma.offlinePayment.create({
      data: { studentId: id.feruza, groupId, month, amountUzs: FEE, periodStart: dateCol(start), periodEnd: dateCol(defaultPeriodEnd(start)) },
    });
    const res = await accept(r, line(id.dilnoza, FEE), line(id.feruza, FEE));
    expect(res.statusCode).toBe(409);
    expect(res.json().message).toContain("Feruza");
    // Tekshiruvdan o'tib, yozishda to'xtasa ham birinchisi qaytariladi (davri boshqa to'lov bilan kesishadi)
    const later = addDays(start, 25);
    if (monthOfYmd(later) !== month)
      expect((await accept(r, line(id.dilnoza, FEE), line(id.feruza, FEE, { start: later, end: defaultPeriodEnd(later) }))).statusCode).toBe(409);
    expect(await pays()).toHaveLength(1);
    expect(await mine()).toMatchObject([{ id: r.id, status: "PENDING" }]);
  });

  it("toʻlov bekor qilinsa chek yana kutadi; Korzinkadan tiklansa ikkinchi marta yozilmaydi", async () => {
    const r = await one();
    await accept(r, line(id.dilnoza, FEE));
    expect((await app.inject({ method: "DELETE", url: `/api/admin/offline-payments/${id.dilnoza}/${month}`, headers: H })).statusCode).toBeLessThan(300);
    expect(await mine()).toHaveLength(1);
    const trash = await prisma.trashItem.findFirstOrThrow({ where: { kind: "OFFLINE_PAYMENT" }, orderBy: { createdAt: "desc" } });
    expect((await req("POST", `/admin/trash/${trash.id}/restore`)).statusCode).toBeLessThan(300);
    expect((await accept(r, line(id.feruza, FEE))).json()).toEqual({ ok: true, already: true });
    expect(await pays()).toHaveLength(1);
    expect(await mine()).toEqual([]);
  });

  it("«Bu chek emas» roʻyxatdan chiqaradi, qaytarsa boʻladi; yozilganini chiqarib boʻlmaydi", async () => {
    const r = await one();
    expect((await req("POST", `/admin/chat-receipts/${r.id}/dismiss`)).statusCode).toBe(200);
    expect(await mine()).toEqual([]);
    expect(await mine("DISMISSED")).toMatchObject([{ id: r.id, reviewedBy: "Ega" }]);
    expect((await accept(r, line(id.dilnoza, FEE))).statusCode).toBe(409);
    expect(await pays()).toEqual([]);
    expect((await req("POST", `/admin/chat-receipts/${r.id}/restore`)).statusCode).toBe(200);
    expect((await accept(r, line(id.dilnoza, FEE))).statusCode).toBe(200);
    expect((await req("POST", `/admin/chat-receipts/${r.id}/dismiss`)).statusCode).toBe(409);
  });

  it("begona oʻquvchiga va notoʻgʻri summaga yozilmaydi; toʻlovga ruxsati yoʻq xodim koʻrmaydi", async () => {
    const r = await one();
    expect((await accept(r, line(id.other, FEE))).statusCode).toBe(403);
    expect((await accept(r, line(id.dilnoza, 100))).statusCode).toBe(400);
    expect((await accept(r)).statusCode).toBe(400);
    const a = await login(app, TG.assistant, "Yordamchi", undefined, { withParent: false });
    await prisma.user.update({ where: { id: a.userId }, data: { role: "ASSISTANT", permissions: ["STUDENTS"] } });
    const again = (await login(app, TG.assistant, "Yordamchi")).headers;
    expect((await req("GET", "/admin/chat-receipts", undefined, again)).statusCode).toBe(403);
    expect((await req("GET", `/admin/chat-receipts/${r.id}/image`, undefined, again)).statusCode).toBe(403);
    expect(await pays()).toEqual([]);
  });

  it("cheki koʻrilmagan oʻquvchiga qarz eslatmasi bormaydi", async () => {
    const remind = async () => {
      await prisma.auditLog.deleteMany({ where: { action: "offline.remind" } });
      await req("POST", "/admin/offline-payments/remind", { groupId });
      return (await prisma.paymentFollowUp.findMany({ where: { studentId: { in: Object.values(id) }, kind: "BOT" } })).map((f) => f.studentId);
    };
    const r = await one();
    const first = await remind();
    expect(first).toContain(id.other);
    expect(first).not.toContain(id.dilnoza);
    expect(first).not.toContain(id.feruza);
    const debtors = (await req("GET", `/admin/stats/payments?month=${currentMonth()}`)).json().debtors as { studentId: string; pendingReceipt: boolean }[];
    expect(debtors.find((d) => d.studentId === id.dilnoza)?.pendingReceipt).toBe(true);
    await req("POST", `/admin/chat-receipts/${r.id}/dismiss`);
    await prisma.paymentFollowUp.deleteMany({ where: { studentId: { in: Object.values(id) } } });
    expect(await remind()).toContain(id.dilnoza);
  });
});
