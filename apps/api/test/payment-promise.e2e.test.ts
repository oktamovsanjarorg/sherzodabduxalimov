import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { addDays, currentMonth, tashkentToday, type FinishedStudent, type OfflineLedger } from "@onatili/shared";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { resolveAudience } from "../src/announce/audience";
import { dateCol } from "../src/billing/offline-period";
import { runSubscriptionReminders } from "../src/billing/reminders";
import { OWNER, createApp, login, parentTgId } from "./helpers";

const prisma = new PrismaClient();
const TG = { owner: 900000871, a: 900000872, b: 900000873, assistant: 900000874 };
const TAG = "E2E-vada";
const today = tashkentToday();
const month = currentMonth();

async function cleanup() {
  await prisma.user.deleteMany({ where: { telegramId: { in: [...Object.values(TG).map(BigInt), parentTgId(TG.a), parentTgId(TG.b)] } } });
  await prisma.group.deleteMany({ where: { name: { startsWith: TAG } } });
  await prisma.plan.deleteMany({ where: { name: { startsWith: TAG } } });
}

/** «To'lamadi»: va'da kunigacha eslatma to'xtaydi; o'qishni tugatgan o'quvchi ro'yxatlardan chiqadi, tarixi qoladi, qaytariladi */
describe("to'lovga va'da va o'qishni tugatgan (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  let groupId = "";
  const id = { a: "", b: "" };
  const user = { a: "", b: "" };
  const req = (method: "GET" | "POST" | "PUT" | "PATCH", url: string, payload?: object, headers = H) =>
    app.inject({ method, url: `/api${url}`, headers, payload });
  const ledger = async (m = month): Promise<OfflineLedger> => (await req("GET", `/admin/offline-payments?groupId=${groupId}&month=${m}`)).json();
  const row = async (who: "a" | "b") => (await ledger()).rows.find((r) => r.studentId === id[who]);
  const finished = async () => ((await req("GET", "/admin/offline-payments/finished")).json() as FinishedStudent[]).filter((r) => r.groupId === groupId);
  const promise = (promisedAt: string) => req("POST", "/admin/payment-followups", { studentId: id.a, month, kind: "PROMISE", promisedAt });
  /** Va'da kuni o'tib ketdi: bazada sana orqaga suriladi */
  const promiseWas = (date: string) => prisma.paymentFollowUp.updateMany({ where: { studentId: id.a, kind: "PROMISE" }, data: { promisedAt: dateCol(date) } });
  const remind = () => req("POST", "/admin/offline-payments/remind", { groupId, studentIds: [id.a] });
  const finish = (who: "a" | "b" = "a") => req("POST", `/admin/offline-payments/students/${id[who]}/finish`);
  const restore = () => req("POST", `/admin/offline-payments/students/${id.a}/restore`);

  beforeAll(async () => {
    await cleanup();
    app = await createApp();
    H = (await login(app, TG.owner, "Ega", OWNER)).headers;
    groupId = (await prisma.group.create({ data: { name: `${TAG} guruh`, monthlyFeeUzs: 350_000 } })).id;
    for (const who of ["a", "b"] as const) {
      user[who] = (await login(app, TG[who], who, undefined, { paid: false })).userId;
      id[who] = (await prisma.studentProfile.findUniqueOrThrow({ where: { userId: user[who] } })).id;
    }
  });
  // Har test ikki qarzdordan boshlanadi: 20 kun oldin boshlagan, to'lamagan
  beforeEach(async () => {
    const studentId = { in: [id.a, id.b] };
    await prisma.paymentFollowUp.deleteMany({ where: { studentId } });
    await prisma.offlinePayment.deleteMany({ where: { studentId } });
    await prisma.attendance.deleteMany({ where: { studentId } });
    await prisma.subscription.deleteMany({ where: { userId: { in: [user.a, user.b] } } });
    await prisma.auditLog.deleteMany({ where: { action: "offline.remind", entityId: `${groupId}:${month}` } });
    await prisma.group.update({ where: { id: groupId }, data: { isActive: true } });
    await prisma.studentProfile.updateMany({
      where: { id: studentId },
      data: { groupId, mode: "OFFLINE", startedOn: dateCol(addDays(today, -20)), finishedAt: null, finishedGroupId: null },
    });
  });
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
    await app?.close();
  });

  it("va'da bergan o'quvchi «Bugun»dagi qarzdorlar soniga kirmaydi, kuni o'tsa qaytadi", async () => {
    const overdue = async () => (await req("GET", "/admin/today")).json().todo.overduePayments.count as number;
    const before = await overdue();
    await promise(addDays(today, 3));
    expect(await overdue()).toBe(before - 1);
    await promiseWas(addDays(today, -1));
    expect(await overdue()).toBe(before);
  });

  it("va'da: ro'yxatda ko'rinadi, holat va Statistika o'zgarmaydi", async () => {
    expect((await row("a"))?.promise).toBeNull();
    const date = addDays(today, 3);
    expect((await promise(date)).statusCode).toBe(201);
    expect(await row("a")).toMatchObject({ state: "DEBTOR", days: 20, promise: { date, broken: false } });
    expect((await row("b"))?.promise).toBeNull();
    const d = (await req("GET", `/admin/stats/payments?month=${month}`)).json();
    const debtor = d.debtors.find((x: { studentId: string }) => x.studentId === id.a);
    expect(debtor).toMatchObject({ amountUzs: 350_000, followUps: [{ kind: "PROMISE", promisedAt: date }] });
  });

  it("va'da kunigacha (shu kuni ham) eslatma bormaydi, kun o'tsa yana boradi", async () => {
    await promise(addDays(today, 3));
    expect((await remind()).statusCode).toBe(409);
    await promiseWas(today);
    expect((await row("a"))?.promise).toEqual({ date: today, broken: false });
    expect((await remind()).statusCode).toBe(409);
    expect(await prisma.paymentFollowUp.count({ where: { studentId: id.a, kind: "BOT" } })).toBe(0);

    await promiseWas(addDays(today, -1));
    expect((await row("a"))?.promise).toEqual({ date: addDays(today, -1), broken: true });
    expect((await remind()).json()).toMatchObject({ students: 1 });
  });

  it("va'da bergan o'quvchi bor guruhda eslatma faqat qolgan qarzdorga boradi", async () => {
    await promise(addDays(today, 3));
    expect((await req("POST", "/admin/offline-payments/remind", { groupId })).json()).toMatchObject({ students: 1 });
    expect(await prisma.paymentFollowUp.findMany({ where: { kind: "BOT", studentId: { in: [id.a, id.b] } }, select: { studentId: true } })).toEqual([
      { studentId: id.b },
    ]);
  });

  it("yangi va'da eskisining o'rniga o'tadi; to'lagach eski va'da keyingi qarzda chiqmaydi", async () => {
    await promise(addDays(today, 1));
    await promiseWas(addDays(today, -2));
    await promise(addDays(today, 5));
    expect((await row("a"))?.promise).toEqual({ date: addDays(today, 5), broken: false });
    // Eski, allaqachon tugagan davr uchun to'lov: o'quvchi yana qarzdor, lekin va'dasi bajarilgan
    const start = addDays(today, -60);
    expect((await req("PUT", "/admin/offline-payments", { studentId: id.a, periodStart: start, periodEnd: addDays(today, -30) })).statusCode).toBe(200);
    expect(await row("a")).toMatchObject({ state: "DEBTOR", promise: null });
  });

  it("to'lagan o'quvchida va'da ko'rinmaydi", async () => {
    await promise(addDays(today, 3));
    await req("PUT", "/admin/offline-payments", { studentId: id.a, periodStart: addDays(today, -20) });
    expect(await row("a")).toMatchObject({ state: "PAID", promise: null });
  });

  it("tugatgan: qarzdor, guruh, davomat va eslatmadan chiqadi; tarixi saqlanadi", async () => {
    await prisma.attendance.create({ data: { groupId, studentId: id.a, date: dateCol(addDays(today, -5)), status: "PRESENT" } });
    await prisma.offlinePayment.create({
      data: { studentId: id.a, groupId, month: "2025-01", amountUzs: 350_000, periodStart: dateCol("2025-01-01"), periodEnd: dateCol("2025-01-31") },
    });
    expect((await finish()).statusCode).toBe(200);
    expect(await row("a")).toBeUndefined();
    expect((await ledger()).totals).toMatchObject({ students: 1, debtors: 1 });
    expect((await req("GET", `/admin/groups/${groupId}/students`)).json().map((s: { studentId: string }) => s.studentId)).toEqual([id.b]);
    const day = (await req("GET", `/admin/groups/${groupId}/attendance?date=${today}`)).json();
    expect(day.rows.map((r: { student: { studentId: string } }) => r.student.studentId)).toEqual([id.b]);
    expect((await remind()).statusCode).toBe(409);
    const stats = (await req("GET", `/admin/stats/payments?month=${month}`)).json();
    expect(stats.debtors.some((x: { studentId: string }) => x.studentId === id.a)).toBe(false);

    expect(await finished()).toMatchObject([{ studentId: id.a, groupName: `${TAG} guruh` }]);
    expect(await prisma.attendance.count({ where: { studentId: id.a } })).toBe(1);
    expect(await prisma.offlinePayment.count({ where: { studentId: id.a } })).toBe(1);
    expect((await ledger("2025-01")).rows.map((r) => r.studentId)).toContain(id.a);
    // Ikkinchi marta bosilsa: guruhda emas
    expect((await finish()).statusCode).toBe(409);
  });

  it("shu oyda to'lagan bo'lsa ham qarzdor bo'lib qolmaydi, tushgan pul hisobda turadi", async () => {
    await prisma.offlinePayment.create({
      data: {
        studentId: id.a,
        groupId,
        month,
        amountUzs: 100_000,
        periodStart: dateCol(addDays(today, -40)),
        periodEnd: dateCol(addDays(today, -10)),
        paidOn: dateCol(today),
      },
    });
    expect(await row("a")).toMatchObject({ state: "DEBTOR" });
    await finish();
    expect(await row("a")).toBeUndefined();
    expect((await req("GET", `/admin/offline-payments/income?groupId=${groupId}&month=${month}`)).json().totalUzs).toBe(100_000);
  });

  it("umumiy e'lon va obunani uzaytirish eslatmasi tugatganga bormaydi", async () => {
    const audience = { roles: ["STUDENT" as const, "PARENT" as const], groupIds: [], modes: [], tags: [], onlyAccepted: true, userIds: [] };
    const has = async () => (await resolveAudience(prisma, audience)).filter((t) => t.chatId === BigInt(TG.a) || t.chatId === parentTgId(TG.a)).length;
    expect(await has()).toBe(2);
    const plan = await prisma.plan.create({ data: { name: `${TAG} tarif`, priceUzs: 150_000, durationDays: 30 } });
    await finish();
    expect(await has()).toBe(0);
    const sent: bigint[] = [];
    const run = () => runSubscriptionReminders(prisma, async (chat) => sent.push(chat), undefined);
    const sub = (startsAt: Date) =>
      prisma.subscription.create({ data: { userId: user.a, planId: plan.id, startsAt, endsAt: new Date(Date.now() + 2 * 86_400_000) } });
    await sub(new Date(Date.now() - 28 * 86_400_000));
    await run();
    expect(sent).not.toContain(BigInt(TG.a));
    // Tugatgandan keyin o'zi obuna olgan bo'lsa, odatdagidek eslatiladi
    await prisma.subscription.deleteMany({ where: { userId: user.a } });
    await sub(new Date(Date.now() + 60_000));
    await run();
    expect(sent).toContain(BigInt(TG.a));
  });

  it("qaytarish: o'z guruhiga, avvalgi holati bilan; ikkinchi marta rad etiladi", async () => {
    await finish();
    expect((await restore()).json()).toMatchObject({ ok: true, groupName: `${TAG} guruh` });
    expect(await row("a")).toMatchObject({ state: "DEBTOR", days: 20 });
    expect(await prisma.studentProfile.findUniqueOrThrow({ where: { id: id.a } })).toMatchObject({ groupId, mode: "OFFLINE", finishedAt: null });
    expect(await finished()).toEqual([]);
    expect((await restore()).statusCode).toBe(409);
  });

  it("guruhi yopilgan bo'lsa qaytarilmaydi; boshqa yo'l bilan guruhga qo'shilsa belgi o'chadi", async () => {
    await finish();
    await prisma.group.update({ where: { id: groupId }, data: { isActive: false } });
    expect((await restore()).statusCode).toBe(409);
    await prisma.group.update({ where: { id: groupId }, data: { isActive: true } });
    expect((await req("PATCH", `/admin/students/${id.a}`, { groupId })).statusCode).toBe(200);
    expect(await finished()).toEqual([]);
    // Keyin oddiy chiqarilsa «Tugatgan»da qayta paydo bo'lmaydi
    await req("PATCH", `/admin/students/${id.a}`, { groupId: null });
    expect(await finished()).toEqual([]);
    await prisma.studentProfile.update({ where: { id: id.a }, data: { groupId } });
    await finish();
    await req("POST", `/admin/groups/${groupId}/students`, { studentIds: [id.a] });
    expect((await prisma.studentProfile.findUniqueOrThrow({ where: { id: id.a } })).finishedAt).toBeNull();
  });

  it("to'lov ruxsati yo'q yordamchi tugatgan deb belgilay olmaydi", async () => {
    const a = await login(app, TG.assistant, "Yordamchi");
    await prisma.user.update({ where: { id: a.userId }, data: { role: "ASSISTANT", permissions: ["STUDENTS", "GROUPS"] } });
    const { headers } = await login(app, TG.assistant, "Yordamchi");
    for (const [method, url] of [
      ["POST", `/admin/offline-payments/students/${id.a}/finish`],
      ["POST", `/admin/offline-payments/students/${id.a}/restore`],
      ["GET", "/admin/offline-payments/finished"],
    ] as const)
      expect((await req(method, url, undefined, headers)).statusCode).toBe(403);
    expect(await row("a")).toBeDefined();
  });
});
