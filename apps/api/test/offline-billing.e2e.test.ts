import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { addDays, currentMonth, defaultPeriodEnd, tashkentToday } from "@onatili/shared";
import { internalKey } from "@onatili/shared/server";
import { Queue } from "bullmq";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { dateCol } from "../src/billing/offline-period";
import { reminderStageFor, runSubscriptionReminders } from "../src/billing/reminders";
import { redisConnection } from "../src/media/queue";
import { NOTIFY_QUEUE, type NotifyJob } from "../src/notify/notify.service";
import { BOT_TOKEN, OWNER, createApp, login, parentTgId } from "./helpers";

const prisma = new PrismaClient();
const TG = { owner: 900000801, offline: 900000802, online: 900000803, paid: 900000804, joiner: 900000805 };
const TAG = "E2E-offline";
const DAY = 86_400_000;
const queue = new Queue<NotifyJob>(NOTIFY_QUEUE, { prefix: "onatili-e2e", connection: redisConnection(process.env.REDIS_URL ?? "redis://localhost:6381") });

async function cleanup() {
  const tg = Object.values(TG).map(BigInt);
  await prisma.user.deleteMany({ where: { telegramId: { in: [...tg, ...Object.values(TG).map(parentTgId)] } } });
  await prisma.group.deleteMany({ where: { name: { startsWith: TAG } } });
  await prisma.course.deleteMany({ where: { title: { startsWith: TAG } } });
  await prisma.plan.deleteMany({ where: { name: { startsWith: TAG } } });
}

describe("Offline guruh: kirish va oylik to'lov; online obuna eslatmalari (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  let OFF: Record<string, string>;
  let ON: Record<string, string>;
  let groupId = "";
  let offlineStudentId = "";
  let paidStudentId = "";
  let lessonId = "";
  const month = currentMonth();
  const req = (method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", url: string, payload?: object, headers = H) =>
    app.inject({ method, url: `/api${url}`, headers, payload });
  const income = async (m = month, group = groupId) => (await req("GET", `/admin/offline-payments/income?groupId=${group}&month=${m}`)).json();
  const jobs = async () => (await queue.getJobs(["waiting", "delayed"])).map((j) => j.data);

  beforeAll(async () => {
    await cleanup();
    await queue.obliterate({ force: true });
    app = await createApp();
    H = (await login(app, TG.owner, "Ega", OWNER)).headers;
    OFF = (await login(app, TG.offline, "Offline", undefined, { paid: false })).headers;
    ON = (await login(app, TG.online, "Online", undefined, { paid: false })).headers;
    await login(app, TG.paid, "Tolagan", undefined, { paid: false });
    // Ota-onalarni tasdiqlaymiz: eslatmalar faqat tasdiqlangan ota-onaga boradi
    await prisma.parentLink.updateMany({
      where: { parent: { telegramId: { in: [parentTgId(TG.offline), parentTgId(TG.paid)] } } },
      data: { status: "APPROVED" },
    });

    const course = await prisma.course.create({ data: { title: `${TAG} kurs`, isPublished: true } });
    const topic = await prisma.topic.create({ data: { courseId: course.id, title: "Mavzu" } });
    lessonId = (await prisma.lesson.create({ data: { topicId: topic.id, title: "Pullik dars", isPublished: true, isFree: false } })).id;

    groupId = (await req("POST", "/admin/groups", { name: `${TAG} 1-guruh` })).json().id;
    const sp = await prisma.studentProfile.findMany({
      where: { user: { telegramId: { in: [BigInt(TG.offline), BigInt(TG.paid)] } } },
      include: { user: true },
    });
    offlineStudentId = sp.find((s) => s.user.telegramId === BigInt(TG.offline))!.id;
    paidStudentId = sp.find((s) => s.user.telegramId === BigInt(TG.paid))!.id;
  });
  afterAll(async () => {
    await cleanup();
    await queue.close();
    await prisma.$disconnect();
    await app?.close();
  });

  it("offline guruhga qo'shilgan o'quvchiga pullik dars ochiladi, chiqarilsa yopiladi", async () => {
    expect((await req("GET", `/lessons/${lessonId}`, undefined, OFF)).statusCode).toBe(403);
    expect((await req("POST", `/admin/groups/${groupId}/students`, { studentIds: [offlineStudentId, paidStudentId] })).statusCode).toBeLessThan(300);

    expect((await req("GET", `/lessons/${lessonId}`, undefined, OFF)).statusCode).toBe(200);
    const me = (await req("GET", "/me", undefined, OFF)).json();
    expect(me.offlineGroup).toEqual({ name: `${TAG} 1-guruh` });
    const b = (await req("GET", "/billing", undefined, OFF)).json();
    expect(b.offline).toMatchObject({ groupName: `${TAG} 1-guruh` });
    expect(b.offline.months[0]).toMatchObject({ month, paid: false });
    // O'qishni boshlashdan oldingi oylar ko'rsatilmaydi: bu oy boshlagan → faqat bu oy; o'tgan oy (20 kun oldin) → 2 oy
    const months = async (startedOn: Date) => {
      await prisma.studentProfile.update({ where: { id: offlineStudentId }, data: { startedOn } });
      return (await req("GET", "/billing", undefined, OFF)).json().offline.months.map((m: { month: string }) => m.month);
    };
    expect(await months(dateCol(`${month}-01`))).toEqual([month]);
    expect(await months(new Date(Date.parse(`${month}-01`) - 20 * 86_400_000))).toHaveLength(2);

    // Online o'quvchi hali ham yopiq
    expect((await req("GET", `/lessons/${lessonId}`, undefined, ON)).statusCode).toBe(403);
    expect((await req("GET", "/billing", undefined, ON)).json().offline).toBeNull();

    // Guruh faol emas -> yopiladi
    await req("PATCH", `/admin/groups/${groupId}`, { isActive: false });
    expect((await req("GET", `/lessons/${lessonId}`, undefined, OFF)).statusCode).toBe(403);
    await req("PATCH", `/admin/groups/${groupId}`, { isActive: true });
  });

  it("guruh havolasi: raqami ro'yxatda bo'lmagan odam guruhga tushmaydi va pullik kontentga kira olmaydi", async () => {
    const code = (await req("POST", `/admin/groups/${groupId}/invite`)).json().inviteUrl.split("start=g_")[1];
    const internal = (path: string, payload: object) =>
      app.inject({ method: "POST", url: `/api/internal/${path}`, headers: { "x-internal-key": internalKey(BOT_TOKEN) }, payload });
    const from = { id: TG.joiner, first_name: "Yangi" };
    expect((await internal("join-group", { code, from })).json().status).toBe("ask_phone");
    const shared = await internal("user-phone", { from, contact: { phone_number: "998901259999", user_id: TG.joiner } });
    expect(shared.json()).toMatchObject({ status: "saved", join: { status: "review" } });
    const joiner = await login(app, TG.joiner, "Yangi", undefined, { withParent: false, accepted: false, paid: false });
    expect((await req("GET", `/lessons/${lessonId}`, undefined, joiner.headers)).statusCode).toBe(403);
  });

  it("to'lov davri o'quvchining o'z sanasidan: kechikish, kesishish va kelajak sanasi", async () => {
    const today = tashkentToday();
    const start = addDays(today, -20); // davr 20 kun oldin boshlangan, bugun to'lamoqda
    const end = defaultPeriodEnd(start);
    const ledger = async () => (await req("GET", `/admin/offline-payments?groupId=${groupId}&month=${month}`)).json();

    const ok = await req("PUT", "/admin/offline-payments", { studentId: offlineStudentId, periodStart: start, amountUzs: 300000, note: "Naqd" });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().lateDays).toBe(20);
    const row = (await ledger()).rows.find((r: { studentId: string }) => r.studentId === offlineStudentId);
    expect(row.paid).toMatchObject({ periodStart: start, periodEnd: end, paidOn: today, lateDays: 20, month: start.slice(0, 7) });
    expect(row.coveredUntil).toBe(end);
    expect(row.nextPeriodStart).toBe(addDays(end, 1));

    // Davr kesishsa bir kun ikki marta to'langan bo'lib qoladi: rad etiladi
    const clash = await req("PUT", "/admin/offline-payments", { studentId: offlineStudentId, periodStart: addDays(start, 5), amountUzs: 300000 });
    expect(clash.statusCode).toBe(409);
    // To'lov sanasi kelajakda bo'lmaydi; davr oxiri boshidan oldin bo'lmaydi
    expect(
      (await req("PUT", "/admin/offline-payments", { studentId: offlineStudentId, periodStart: addDays(end, 1), paidOn: addDays(today, 3), amountUzs: 1 }))
        .statusCode,
    ).toBe(400);
    expect(
      (await req("PUT", "/admin/offline-payments", { studentId: offlineStudentId, periodStart: addDays(end, 1), periodEnd: end, amountUzs: 1 })).statusCode,
    ).toBe(400);

    // Davr tugagach qarzdor, necha kun o'tgani ko'rinadi (davr oxirini o'tgan sanaga surib sinaymiz)
    await prisma.offlinePayment.updateMany({
      where: { studentId: offlineStudentId },
      data: { periodStart: dateCol(addDays(today, -40)), periodEnd: dateCol(addDays(today, -10)) },
    });
    const late = (await ledger()).rows.find((r: { studentId: string }) => r.studentId === offlineStudentId);
    expect(late.paid).toBeNull();
    expect(late.overdueDays).toBe(10);
    expect(late.nextPeriodStart).toBe(addDays(today, -9));

    // Davrni bekor qilish to'lovning o'z oyi bilan
    expect((await req("DELETE", `/admin/offline-payments/${offlineStudentId}/${start.slice(0, 7)}`)).statusCode).toBe(200);
  });

  it("ega: oylik summa, to'lovni belgilash (ota-onaga xabar), qarzdorlarga eslatma", async () => {
    expect((await req("PATCH", `/admin/offline-payments/groups/${groupId}/fee`, { monthlyFeeUzs: 300000 })).statusCode).toBe(200);
    let l = (await req("GET", `/admin/offline-payments?groupId=${groupId}&month=${month}`)).json();
    // Bittasi 20+ kun oldin boshlagan (qarzdor), ikkinchisi bugun qo'shilgan (muhlat ichida, qarzdor emas)
    expect(l.totals).toEqual({ students: 2, paid: 0, partial: 0, debtors: 1, waiting: 1, free: 0, noStart: 0 });
    expect((await req("GET", `/admin/offline-payments?groupId=${groupId}`, undefined, OFF)).statusCode).toBe(403);

    // Summa ko'rsatilmasa guruh summasi olinadi
    expect((await req("PUT", "/admin/offline-payments", { studentId: paidStudentId, month, note: "Naqd" })).statusCode).toBe(200);
    l = (await req("GET", `/admin/offline-payments?groupId=${groupId}&month=${month}`)).json();
    expect(l.totals).toMatchObject({ students: 2, paid: 1, debtors: 1, waiting: 0 });
    expect((await income()).totalUzs).toBe(300000);
    expect(l.rows[0].paid).toBeNull(); // qarzdorlar tepada
    expect(l.rows[1].paid).toMatchObject({ amountUzs: 300000, note: "Naqd" });
    expect((await jobs()).some((j) => j.chatId === String(parentTgId(TG.paid)) && j.text.includes("qabul qilindi"))).toBe(true);

    // Ustoz kartani kiritgan: eslatmada karta raqami ko'rinadi (kartaga o'tkazib to'lash mumkin)
    expect((await req("PUT", "/admin/billing-settings", { number: "8600000000001234", holder: "Test Ustoz" })).statusCode).toBe(200);
    const r = (await req("POST", "/admin/offline-payments/remind", { groupId, month })).json();
    expect(r).toEqual({ students: 1, messages: 2 }); // ota-ona + o'quvchining o'zi
    const texts = (await jobs()).filter((j) => j.chatId === String(parentTgId(TG.offline))).map((j) => j.text);
    expect(texts.some((t) => t.includes("hali qabul qilinmagan") && t.includes("300 000") && t.includes("8600 0000 0000 1234"))).toBe(true);
    // Offline o'quvchining to'lov sahifasida ham karta bor
    expect((await req("GET", "/billing", undefined, OFF)).json().card).toMatchObject({ number: "8600000000001234" });
    // Qayta-qayta yuborib bo'lmaydi
    expect((await req("POST", "/admin/offline-payments/remind", { groupId, month })).statusCode).toBe(409);

    // Offline o'quvchi obuna sotib olishi shart emas
    const plan = (await req("POST", "/admin/plans", { name: `${TAG} oy`, priceUzs: 100000, durationDays: 30 })).json();
    const up = await app.inject({
      method: "POST",
      url: `/api/billing/payments?planId=${plan.id}`,
      headers: { ...OFF, "content-type": "image/jpeg" },
      payload: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]),
    });
    expect(up.statusCode).toBe(409);

    // Guruhdan chiqqan o'quvchining to'lovini tahrirlash (avval 500 xato berardi) va boshqa guruhda ikki marta hisoblanmasligi
    const g2 = (await req("POST", "/admin/groups", { name: `${TAG} 2-guruh` })).json().id;
    await req("POST", `/admin/groups/${g2}/students`, { studentIds: [paidStudentId] });
    expect((await req("PUT", "/admin/offline-payments", { studentId: paidStudentId, month, amountUzs: 250000, note: "Tuzatildi" })).statusCode).toBe(200);
    const l2 = (await req("GET", `/admin/offline-payments?groupId=${g2}&month=${month}`)).json();
    expect((await income()).totalUzs).toBe(250000); // to'lov 1-guruhda olingan
    expect(l2.totals.paid).toBe(1); // 2-guruhda "to'lagan", lekin summa qayta qo'shilmaydi
    expect((await income(month, g2)).totalUzs).toBe(0);
    await req("DELETE", `/admin/groups/${g2}/students/${paidStudentId}`);
    await req("POST", `/admin/groups/${groupId}/students`, { studentIds: [paidStudentId] });

    expect((await req("DELETE", `/admin/offline-payments/${paidStudentId}/${month}`)).statusCode).toBe(200);
    expect((await req("GET", `/admin/offline-payments?groupId=${groupId}&month=${month}`)).json().totals.paid).toBe(0);
  });

  it("ikki oyga tushgan davr: ikkala oyda «to'lagan», summa faqat boshlangan oyda; 1 so'm rad etiladi", async () => {
    // Davr o'tgan oyda boshlanib, bugunni ham qoplaydi (masalan, 25.11 – 24.12)
    const start = addDays(`${month}-01`, -3);
    const prev = start.slice(0, 7);
    const body = { studentId: paidStudentId, periodStart: start, periodEnd: addDays(tashkentToday(), 5), note: "Naqd" };
    expect((await req("PUT", "/admin/offline-payments", { ...body, amountUzs: 1 })).statusCode).toBe(400);
    expect((await req("PUT", "/admin/offline-payments", { ...body, amountUzs: 500000 })).statusCode).toBe(200);
    const now = (await req("GET", `/admin/offline-payments?groupId=${groupId}&month=${month}`)).json();
    const before = (await req("GET", `/admin/offline-payments?groupId=${groupId}&month=${prev}`)).json();
    expect(now.totals.paid).toBe(1);
    expect(before.totals.paid).toBe(1);
    // Pul bugun olingan bo'lsa ham o'tgan oyniki: shu oyda faqat izohda ko'rinadi
    expect(await income()).toMatchObject({ totalUzs: 0, otherMonths: [{ month: prev, amountUzs: 500000 }] });
    expect(await income(prev)).toMatchObject({ totalUzs: 500000, otherMonths: [] });
    expect((await req("DELETE", `/admin/offline-payments/${paidStudentId}/${prev}`)).statusCode).toBe(200);
  });

  it("to'lovlar tahlili: qarzdorlar, bot eslatmasi tarixda, qo'ng'iroq/va'da yozuvlari; faqat ega", async () => {
    expect((await req("GET", `/admin/stats/payments?month=${month}`, undefined, OFF)).statusCode).toBe(403);
    const d = (await req("GET", `/admin/stats/payments?month=${month}`)).json();
    const g = d.offline.groups.find((x: { groupId: string }) => x.groupId === groupId);
    expect(g).toMatchObject({ feeUzs: 300000, students: 2, paid: 0, debtors: 1, waiting: 1, expectedUzs: 600000 });
    const me = d.debtors.find((x: { studentId: string }) => x.studentId === offlineStudentId);
    expect(me.kind).toBe("OFFLINE");
    expect(me.overdue.days).toBeGreaterThan(5);
    expect(me.amountUzs % 300000).toBe(0); // narx × to'lanmagan oylar
    expect(d.debtors.some((x: { studentId: string }) => x.studentId === paidStudentId)).toBe(false); // muhlatda: qarzdor emas
    // Avvalgi testdagi bot eslatmasi tarixga yozilgan
    expect(me.followUps.some((f: { kind: string }) => f.kind === "BOT")).toBe(true);
    expect(d.forecast.endOfMonthUzs).toBeGreaterThanOrEqual(d.total.collectedUzs);
    expect(d.total).toHaveProperty("plannedCollectedUzs");
    expect(d.essays).toHaveProperty("collectedUzs");

    // Guruhga narx yozilmagan: Tariflardagi umumiy oylik narx olinadi (0 so'm emas)
    const g3 = (await req("POST", "/admin/groups", { name: `${TAG} 3-guruh` })).json().id;
    await req("POST", `/admin/groups/${g3}/students`, { studentIds: [offlineStudentId] });
    const l3 = (await req("GET", `/admin/offline-payments?groupId=${g3}&month=${month}`)).json();
    expect(l3.group.ownFeeUzs).toBeNull();
    expect(l3.group.monthlyFeeUzs).toBe(l3.group.defaultFeeUzs);
    expect(l3.group.defaultFeeUzs).toBeGreaterThan(0);
    expect((await req("PUT", "/admin/offline-payments", { studentId: offlineStudentId, month: "2026-01" })).statusCode).toBe(200);
    expect((await prisma.offlinePayment.findFirstOrThrow({ where: { studentId: offlineStudentId, month: "2026-01" } })).amountUzs).toBe(l3.group.defaultFeeUzs);
    await req("DELETE", `/admin/offline-payments/${offlineStudentId}/2026-01`);
    const d3 = (await req("GET", `/admin/stats/payments?month=${month}`)).json();
    expect(d3.offline.groups.find((x: { groupId: string }) => x.groupId === g3).feeUzs).toBe(l3.group.defaultFeeUzs);
    expect(d3.offline.feeMissing).toBe(0);
    await req("POST", `/admin/groups/${groupId}/students`, { studentIds: [offlineStudentId] });
    await req("DELETE", `/admin/groups/${g3}`);

    expect((await req("POST", "/admin/payment-followups", { studentId: offlineStudentId, month, kind: "PROMISE" })).statusCode).toBe(400); // sana kerak
    const f = await req("POST", "/admin/payment-followups", {
      studentId: offlineStudentId,
      month,
      kind: "PROMISE",
      promisedAt: `${month}-20`,
      note: "Otasi oylikdan keyin",
    });
    expect(f.statusCode).toBe(201);
    const again = (await req("GET", `/admin/stats/payments?month=${month}`))
      .json()
      .debtors.find((x: { studentId: string }) => x.studentId === offlineStudentId);
    expect(again.followUps[0]).toMatchObject({ kind: "PROMISE", promisedAt: `${month}-20`, note: "Otasi oylikdan keyin" });
    expect((await req("DELETE", `/admin/payment-followups/${f.json().id}`)).statusCode).toBe(200);
    const bot = again.followUps.find((x: { kind: string }) => x.kind === "BOT");
    expect((await req("DELETE", `/admin/payment-followups/${bot.id}`)).statusCode).toBe(404); // bot yozuvi o'chmaydi
  });

  it("online obuna: 3 kun, 1 kun qolganda va tugaganda bittadan eslatma; uzaytirilganga yuborilmaydi", async () => {
    const now = new Date();
    expect([5, 2.5, 0.5, -0.1].map((d) => reminderStageFor(new Date(now.getTime() + d * DAY), now))).toEqual([0, 1, 2, 3]);

    const user = await prisma.user.findUniqueOrThrow({ where: { telegramId: BigInt(TG.online) } });
    const plan = await prisma.plan.findFirstOrThrow({ where: { name: { startsWith: TAG } } });
    const sub = await prisma.subscription.create({
      data: { userId: user.id, planId: plan.id, startsAt: new Date(now.getTime() - 28 * DAY), endsAt: new Date(now.getTime() + 2.5 * DAY) },
    });

    const sent: { chatId: bigint; text: string; url?: string }[] = [];
    const send = async (chatId: bigint, text: string, b?: { webAppUrl: string }) => void sent.push({ chatId, text, url: b?.webAppUrl });
    const mine = () => sent.filter((x) => x.chatId === BigInt(TG.online));
    const run = (t: Date) => runSubscriptionReminders(prisma, send, "https://app.example.uz", t);

    await run(now);
    await run(now); // ikkinchi marta yuborilmaydi
    expect(mine()).toHaveLength(1);
    expect(mine()[0]).toMatchObject({ url: "https://app.example.uz/subscribe" });
    expect(mine()[0].text).toContain("3 kun");

    await run(new Date(now.getTime() + 2 * DAY)); // 0,5 kun qoldi
    expect(mine()[1].text).toContain("ertaga");
    await run(new Date(now.getTime() + 3 * DAY)); // tugadi
    expect(mine()[2].text).toContain("tugadi");
    await run(new Date(now.getTime() + 3.5 * DAY));
    expect(mine()).toHaveLength(3);

    // Imtiyoz: tugaganiga 1 kun bo'lmagan obuna hali ochiq
    await prisma.subscription.update({ where: { id: sub.id }, data: { endsAt: new Date(Date.now() - 3600_000) } });
    expect((await req("GET", `/lessons/${lessonId}`, undefined, ON)).statusCode).toBe(200);
    expect((await req("GET", "/admin/subscriptions")).json().lapsed.some((s: { id: string }) => s.id === sub.id)).toBe(true);
    await prisma.subscription.update({ where: { id: sub.id }, data: { endsAt: new Date(Date.now() - 1.1 * DAY) } });
    expect((await req("GET", `/lessons/${lessonId}`, undefined, ON)).statusCode).toBe(403);

    // Uzaytirilgan obunaga eslatma ketmaydi
    const s2 = await prisma.subscription.create({ data: { userId: user.id, planId: plan.id, startsAt: now, endsAt: new Date(now.getTime() + 2 * DAY) } });
    await prisma.subscription.create({ data: { userId: user.id, planId: plan.id, startsAt: s2.endsAt, endsAt: new Date(s2.endsAt.getTime() + 30 * DAY) } });
    const before = mine().length;
    await run(now);
    expect(mine()).toHaveLength(before);
  });
});
