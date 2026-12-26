import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { ESSAY_RUBRIC, addDays, currentMonth, tashkentToday, type EssayTopic, type MyEssaySummary, type MyToday } from "@onatili/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp, login, parentTgId } from "./helpers";

const prisma = new PrismaClient();
const IDS = { solo: 900001301, grouped: 900001302, other: 900001303 };
const ALL = Object.values(IDS).flatMap((id) => [BigInt(id), parentTgId(id)]);
const GROUPS = ["E2E bugun guruhi", "E2E bugun boshqa guruh"];
const CODES = ["E2E-TD-OPEN", "E2E-TD-CLOSED"];
const today = tashkentToday();
const dateCol = (ymd: string) => new Date(`${ymd}T00:00:00Z`);
const criteria = (score: (key: string) => number) => ESSAY_RUBRIC.map((c) => ({ key: c.key, label: c.label, score: score(c.key), max: c.max, comment: null }));

async function cleanup() {
  await prisma.externalTest.deleteMany({ where: { code: { in: CODES } } });
  await prisma.essayBatch.deleteMany({ where: { groupName: { in: GROUPS } } });
  await prisma.attendance.deleteMany({ where: { group: { name: { in: GROUPS } } } });
  await prisma.user.deleteMany({ where: { telegramId: { in: ALL } } });
  await prisma.group.deleteMany({ where: { name: { in: GROUPS } } });
}

describe("R-03: o'quvchi «Bugun», esse bandlari, mavzular, ota-onaga dars gapi (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  let userId: string;
  let studentId: string;
  let groupId: string;
  const get = async <T>(url: string, headers = H) => (await app.inject({ method: "GET", url: `/api${url}`, headers })).json() as T;
  const todayView = () => get<MyToday>("/me/today");

  beforeAll(async () => {
    await cleanup();
    app = await createApp();
    const s = await login(app, IDS.grouped, "Dilnoza");
    H = s.headers;
    userId = s.userId;
    const g = await prisma.group.create({ data: { name: GROUPS[0]!, schedule: "Har kuni 00:00", monthlyFeeUzs: 350_000 } });
    groupId = g.id;
    studentId = (await prisma.studentProfile.update({ where: { userId }, data: { groupId, startedOn: dateCol(addDays(today, -40)) } })).id;
  });
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
    await app?.close();
  });

  it("kirmagan foydalanuvchiga yopiq", async () => {
    expect((await app.inject({ method: "GET", url: "/api/me/today" })).statusCode).toBe(401);
    expect((await app.inject({ method: "GET", url: "/api/essays/topics" })).statusCode).toBe(401);
  });

  it("guruhsiz yangi o'quvchi: asosiy ish — esse yozish, dars va to'lov yo'q", async () => {
    const solo = await login(app, IDS.solo, "Jasur", undefined, { withParent: false });
    const t = await get<MyToday>("/me/today", solo.headers);
    expect(t).toMatchObject({ date: today, group: null, main: { kind: "WRITE_ESSAY" }, lastLesson: null, results: [], payment: null });
    expect(t.essay.sentToday).toBe(0);
    expect(typeof t.hasLessons).toBe("boolean");
    expect(await get<EssayTopic[]>("/essays/topics", solo.headers)).toEqual([]);
  });

  it("oxirgi dars: keldi, baho, izoh", async () => {
    await prisma.attendance.create({ data: { groupId, studentId, date: dateCol(addDays(today, -2)), status: "ABSENT" } });
    await prisma.attendance.create({ data: { groupId, studentId, date: dateCol(today), status: "PRESENT", grade: 5, note: "Faol qatnashdi" } });
    const t = await todayView();
    expect(t.group).toEqual({ name: GROUPS[0], schedule: "Har kuni 00:00" });
    expect(t.lastLesson).toEqual({ date: today, status: "PRESENT", grade: 5, note: "Faol qatnashdi", reason: null });
  });

  it("to'lov muddati: 3 kun qolganda ogohlantirish, kechiksa qizil", async () => {
    const pay = (end: string) =>
      prisma.offlinePayment.update({
        where: { studentId_month: { studentId, month: currentMonth() } },
        data: { amountUzs: 350_000, periodStart: dateCol(addDays(end, -30)), periodEnd: dateCol(end) },
      });
    await pay(addDays(today, 10));
    expect((await todayView()).payment).toMatchObject({ state: "PAID", level: "none", daysLeft: 10, feeUzs: 350_000, coveredUntil: addDays(today, 10) });
    await pay(addDays(today, 2));
    expect((await todayView()).payment).toMatchObject({ state: "PAID", level: "soon", daysLeft: 2, overdueDays: null });
    await pay(addDays(today, -2));
    expect((await todayView()).payment).toMatchObject({ state: "DUE", level: "due", overdueDays: 2 });
    await pay(addDays(today, -9));
    expect((await todayView()).payment).toMatchObject({ state: "DEBTOR", level: "overdue", daysLeft: null, overdueDays: 9 });
  });

  it("esse: tekshirilmoqda → AI taxmini (12 band) → ustoz bahosi yangi natija bo'lib chiqadi", async () => {
    const e = await prisma.essay.create({ data: { userId, prompt: "Kitob o'qish odat bo'lishi kerakmi?", text: "...", status: "AI_CHECKING" } });
    let t = await todayView();
    expect(t.main).toEqual({ kind: "ESSAY_CHECKING", essayId: e.id, prompt: e.prompt });
    expect(t.essay.sentToday).toBe(1);
    expect((await get<MyEssaySummary[]>("/essays"))[0]).toMatchObject({ id: e.id, score: null, source: null, bands: [], groupEssay: false });

    await prisma.essay.update({ where: { id: e.id }, data: { status: "AI_CHECKED" } });
    await prisma.essayReview.create({
      data: { essayId: e.id, source: "AI", totalScore: 17.5, criteria: criteria((k) => (k === "punctuation" ? 0.5 : k === "style" ? 0.5 : 1.5)) },
    });
    t = await todayView();
    // AI taxmini «yangi natija» emas: asosiy ish — bugungi esse
    expect(t.main).toEqual({ kind: "ESSAY_DONE", essayId: e.id, prompt: e.prompt, atTeacher: false });
    // Ustozga yuborilgan esse: natija hali yo'q, ilova «Natijani ochish» demaydi
    await prisma.essay.update({ where: { id: e.id }, data: { status: "SUBMITTED" } });
    expect((await todayView()).main).toMatchObject({ kind: "ESSAY_DONE", essayId: e.id, atTeacher: true });
    await prisma.essay.update({ where: { id: e.id }, data: { status: "AI_CHECKED" } });
    expect(t.results[0]).toMatchObject({ kind: "ESSAY", id: e.id, source: "AI", score: 17.5, max: 24, groupEssay: false });
    let row = (await get<MyEssaySummary[]>("/essays"))[0]!;
    expect(row).toMatchObject({ source: "AI", score: { total: 17.5, max: 24 } });
    expect(row.bands.map((b) => b.key)).toEqual(ESSAY_RUBRIC.map((c) => c.key));
    expect(row.bands.find((b) => b.key === "punctuation")).toMatchObject({ label: "Punktuatsiya", score: 0.5, max: 2 });
    // Ro'yxatda band izohlari yo'q: yengil javob
    expect(Object.keys(row.bands[0]!).sort()).toEqual(["group", "key", "label", "max", "score"]);

    await prisma.essay.update({ where: { id: e.id }, data: { status: "REVIEWED" } });
    await prisma.essayReview.create({ data: { essayId: e.id, source: "TEACHER", totalScore: 21, criteria: criteria((k) => (k === "style" ? 1 : 2)) } });
    t = await todayView();
    expect(t.main).toMatchObject({ kind: "NEW_RESULT", result: { kind: "ESSAY", id: e.id, source: "TEACHER", score: 21 } });
    expect(t.results.filter((r) => r.id === e.id)).toHaveLength(1);
    row = (await get<MyEssaySummary[]>("/essays"))[0]!;
    expect(row).toMatchObject({ source: "TEACHER", score: { total: 21, max: 24 } });
    expect(row.bands.find((b) => b.key === "style")?.score).toBe(1);

    // Maxsus holat (mavzuga mos emas): ball bor, bandlar yo'q
    const off = await prisma.essay.create({ data: { userId, prompt: "Boshqa", text: "...", status: "AI_CHECKED" } });
    await prisma.essayReview.create({ data: { essayId: off.id, source: "AI", totalScore: 2, special: "OFF_TOPIC", criteria: [] } });
    expect((await get<MyEssaySummary[]>("/essays")).find((x) => x.id === off.id)).toMatchObject({ source: "AI", score: { total: 2 }, bands: [] });
  });

  it("sinov natijasi: faqat e'lon qilingani, o'rin bilan; eski natija «yangi» emas", async () => {
    const other = await login(app, IDS.other, "Boshqa");
    const otherSp = await prisma.studentProfile.findUniqueOrThrow({ where: { userId: other.userId } });
    const res = (testId: string, sid: string, percent: number) => ({
      data: {
        testId,
        studentId: sid,
        key: `name:${sid}`,
        name: "X",
        correct: 1,
        wrong: 0,
        blank: 0,
        score: 1,
        maxScore: 1,
        percent,
        scaledScore: percent,
        grade: "B+",
        answers: "c",
      },
    });
    const base = { source: "CSV" as const, questionCount: 1, takenAt: new Date(Date.now() - 5 * 86_400_000) };
    const open = await prisma.externalTest.create({ data: { ...base, code: CODES[0]!, title: "Milliy sinov", publishedAt: new Date() } });
    const closed = await prisma.externalTest.create({ data: { ...base, code: CODES[1]!, title: "Yopiq sinov" } });
    const mine = await prisma.externalResult.create(res(open.id, studentId, 52.4));
    await prisma.externalResult.create(res(open.id, otherSp.id, 61.2));
    await prisma.externalResult.create(res(closed.id, studentId, 90));

    let t = await todayView();
    expect(t.results.filter((r) => r.kind === "TEST")).toMatchObject([
      { id: mine.id, title: "Milliy sinov", grade: "B+", scaledScore: 52.4, rank: 2, participants: 2 },
    ]);
    // Eng yangi natija — hozir e'lon qilingan sinov
    expect(t.main).toMatchObject({ kind: "NEW_RESULT", result: { kind: "TEST", id: mine.id } });
    expect(t.results[0]).toMatchObject({ kind: "TEST", id: mine.id });

    // 3 kun oldin e'lon qilingan va baholangan: asosiy ish yana esse
    const old = new Date(Date.now() - 3 * 86_400_000);
    await prisma.externalTest.update({ where: { id: open.id }, data: { publishedAt: old } });
    await prisma.essayReview.updateMany({ where: { essay: { userId } }, data: { createdAt: old } });
    await prisma.essay.updateMany({ where: { userId }, data: { createdAt: old } });
    t = await todayView();
    expect(t.main).toEqual({ kind: "WRITE_ESSAY" });
    expect(t.essay.sentToday).toBe(0);
    expect(t.results.length).toBeGreaterThanOrEqual(2);
  });

  it("ustoz bergan mavzular: faqat o'z guruhiniki, takrorsiz, yozilgani belgilangan", async () => {
    const g2 = await prisma.group.create({ data: { name: GROUPS[1]! } });
    const mk = (prompt: string, gid: string, name: string, daysAgo: number) =>
      prisma.essayBatch.create({ data: { groupId: gid, groupName: name, prompt, createdAt: new Date(Date.now() - daysAgo * 86_400_000) } });
    await mk("Yoshlar chet elda o'qishi kerakmi?", groupId, GROUPS[0]!, 8);
    const written = await mk("Vatan ostonadan boshlanadi", groupId, GROUPS[0]!, 3);
    await mk("Vatan  ostonadan boshlanadi", groupId, GROUPS[0]!, 5);
    await mk("Kitob o'qish odat bo'lishi kerakmi?", groupId, GROUPS[0]!, 1);
    await mk("Juda eski mavzu", groupId, GROUPS[0]!, 90);
    await mk("Boshqa guruh mavzusi", g2.id, GROUPS[1]!, 1);
    // Guruhda yozilgan (ustoz kiritgan) esse: e'lon qilinmagan bo'lsa ham mavzu «yozilgan»
    await prisma.essay.create({ data: { userId, prompt: written.prompt, status: "DRAFT", batchId: written.id, enteredById: userId } });

    const topics = await get<EssayTopic[]>("/essays/topics");
    expect(topics.map((x) => [x.prompt, x.written])).toEqual([
      // O'zi shu mavzuda esse yuborgan (oldingi test)
      ["Kitob o'qish odat bo'lishi kerakmi?", true],
      ["Vatan ostonadan boshlanadi", true],
      ["Yoshlar chet elda o'qishi kerakmi?", false],
    ]);
    expect(topics.every((x) => x.source === "GROUP_ESSAY" && !Number.isNaN(Date.parse(x.date)))).toBe(true);
    // E'lon qilinmagan guruh essesi o'quvchining ro'yxati va "Bugun"iga chiqmaydi
    expect((await get<MyEssaySummary[]>("/essays")).some((x) => x.groupEssay)).toBe(false);
  });

  it("ota-onaga bitta gap: bugun keldi (baho bilan) yoki kelmadi", async () => {
    const P = (await login(app, Number(parentTgId(IDS.grouped)), "Ota")).headers;
    const lesson = async () =>
      (await get<{ lesson: { when: string; tone: string; text: string; note: string | null; monthText: string | null } }>(`/me/children/${studentId}`, P))
        .lesson;
    expect(await lesson()).toMatchObject({ when: "today", tone: "good", text: "Darsga keldi, baho 5", note: "Faol qatnashdi" });
    expect((await lesson()).monthText).toMatch(/ta dars/);

    await prisma.attendance.update({ where: { studentId_date: { studentId, date: dateCol(today) } }, data: { status: "ABSENT", grade: null, note: null } });
    expect(await lesson()).toMatchObject({ when: "today", tone: "bad", text: "Darsga kelmadi" });

    // Bugun belgi yo'q, jadval bo'yicha dars boshlangan: taxmin qilinmaydi
    await prisma.attendance.delete({ where: { studentId_date: { studentId, date: dateCol(today) } } });
    expect(await lesson()).toMatchObject({ when: "unmarked", tone: "neutral", text: "Bugungi dars davomati hali belgilanmagan" });
    // Jadval tushunarsiz: oxirgi dars
    await prisma.group.update({ where: { id: groupId }, data: { schedule: null } });
    expect(await lesson()).toMatchObject({ when: "last", tone: "bad", text: "Oxirgi darsga kelmadi" });
  });
});
