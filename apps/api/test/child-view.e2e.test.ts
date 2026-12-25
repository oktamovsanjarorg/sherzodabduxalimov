import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { OWNER, createApp, login, parentTgId } from "./helpers";

const prisma = new PrismaClient();
const STAFF = { owner: 900000906, assistant: 900000907 };
const IDS = [900000901, 900000902, 900000903, 900000904, 900000905];
const PAY_IDS = [900000908, 900000909, 900000910, 900000911, 900000912];
const ALL = [...[...IDS, ...PAY_IDS].flatMap((id) => [BigInt(id), parentTgId(id)]), ...Object.values(STAFF).map(BigInt)];
const GROUP = "E2E belgi guruhi";
const day = (n: number) => new Date(Date.parse(new Date().toISOString().slice(0, 10)) - n * 86_400_000);

async function cleanup() {
  await prisma.attendance.deleteMany({ where: { group: { name: GROUP } } });
  await prisma.user.deleteMany({ where: { telegramId: { in: ALL } } });
  await prisma.group.deleteMany({ where: { name: GROUP } });
}

describe("Ota-ona paneli: haqiqiy ma'lumotdagi holatlar (e2e)", () => {
  let app: NestFastifyApplication;
  beforeAll(async () => {
    await cleanup();
    app = await createApp();
  });
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
    await app?.close();
  });

  it("butun guruhga bir xil «1» qo'yilgan kun baho hisoblanmaydi", async () => {
    const g = await prisma.group.create({ data: { name: GROUP } });
    const sps: { id: string; userId: string }[] = [];
    for (const id of IDS) {
      const s = await login(app, id, `O'quvchi${id % 10}`);
      sps.push(await prisma.studentProfile.update({ where: { userId: s.userId }, data: { groupId: g.id } }));
    }
    // 3 kun oldin: hammasiga «1» (belgi). Kecha: har xil baholar
    for (const [i, sp] of sps.entries()) {
      await prisma.attendance.create({ data: { groupId: g.id, studentId: sp.id, date: day(3), status: "PRESENT", grade: 1 } });
      await prisma.attendance.create({ data: { groupId: g.id, studentId: sp.id, date: day(1), status: "PRESENT", grade: i === 0 ? 4 : 1 + i } });
    }
    const P = (await login(app, Number(parentTgId(IDS[0]!)), "Ota")).headers;
    const d = (await app.inject({ method: "GET", url: `/api/me/children/${sps[0]!.id}`, headers: P })).json();
    expect(d.attendance.records.map((r: { grade: number | null }) => r.grade)).toEqual([4, null]);
    expect(d.attendance.month.avgGrade).toBe(4);

    // E'lon qilinmagan test: natijasiz «tekshirilmoqda»; AI tekshirgan esse — AI taxmini yorlig'i bilan
    const t = await prisma.externalTest.create({ data: { source: "CSV", code: "E2E-CV", title: "Yopiq mock", questionCount: 3 } });
    await prisma.externalResult.create({
      data: {
        testId: t.id,
        studentId: sps[0]!.id,
        key: "name:x",
        name: "X",
        correct: 1,
        wrong: 2,
        blank: 0,
        score: 1,
        maxScore: 3,
        percent: 33,
        answers: "cww",
      },
    });
    const e = await prisma.essay.create({ data: { userId: sps[0]!.userId, prompt: "Vatan", text: "...", status: "AI_CHECKED" } });
    await prisma.essayReview.create({ data: { essayId: e.id, source: "AI", totalScore: 15, criteria: [] } });
    const d2 = (await app.inject({ method: "GET", url: `/api/me/children/${sps[0]!.id}`, headers: P })).json();
    expect(d2.tests).toEqual([]);
    expect(d2.pendingTests).toMatchObject([{ title: "Yopiq mock" }]);
    expect(d2.essays).toMatchObject([{ title: "Vatan", source: "ai", score: 15 }]);

    // E'lon qilinmagan guruh essesi (ustoz baholagan) va ustoz kiritib faqat AI tekshirgani ota-onaga ko'rinmaydi
    const uid = sps[0]!.userId;
    const batch = await prisma.essayBatch.create({ data: { groupName: GROUP, prompt: "Kitob" } });
    const grouped = await prisma.essay.create({
      data: { userId: uid, prompt: "Kitob", text: "...", status: "AI_CHECKED", batchId: batch.id, enteredById: uid },
    });
    await prisma.essayReview.create({ data: { essayId: grouped.id, source: "TEACHER", totalScore: 18, criteria: [] } });
    const entered = await prisma.essay.create({
      data: { userId: uid, prompt: "Ona", text: "...", status: "AI_CHECKED", enteredById: uid },
    });
    await prisma.essayReview.create({ data: { essayId: entered.id, source: "AI", totalScore: 12, criteria: [] } });
    const essays = async () => (await app.inject({ method: "GET", url: `/api/me/children/${sps[0]!.id}`, headers: P })).json().essays as { title: string }[];
    expect((await essays()).map((x) => x.title)).toEqual(["Vatan"]);
    // «E'lon qilish»dan keyin guruh essesi va bahosi ko'rinadi
    await prisma.essayBatch.update({ where: { id: batch.id }, data: { publishedAt: new Date() } });
    expect(await essays()).toEqual(expect.arrayContaining([expect.objectContaining({ title: "Kitob", source: "teacher", score: 18 })]));
    expect((await essays()).map((x) => x.title).sort()).toEqual(["Kitob", "Vatan"]);
    await prisma.essayBatch.delete({ where: { id: batch.id } });
    await prisma.externalTest.delete({ where: { id: t.id } });
  });

  it("to'lov: kechikkan, muhlat ichida, qisman, hech to'lamagan va to'lovi joyida farzandlar bitta ota-onada", async () => {
    const g = await prisma.group.create({ data: { name: GROUP, monthlyFeeUzs: 350_000 } });
    const kids = [];
    for (const [i, id] of PAY_IDS.entries()) kids.push(await login(app, id, `Tolov${i}`, undefined, { paid: false }));
    const parent = await login(app, Number(parentTgId(PAY_IDS[0]!)), "Ota");
    // [davr oxiri necha kun oldin, summa]; null — to'lov yo'q
    const cases = [[15, 350_000], [2, 350_000], [-10, 100_000], [-20, 350_000], null] as const;
    const got = [];
    for (const [i, c] of cases.entries()) {
      const sp = await prisma.studentProfile.update({ where: { userId: kids[i]!.userId }, data: { groupId: g.id, startedOn: day(90) } });
      await prisma.parentLink.upsert({
        where: { parentId_studentId: { parentId: parent.userId, studentId: sp.id } },
        create: { parentId: parent.userId, studentId: sp.id, status: "APPROVED" },
        update: { status: "APPROVED" },
      });
      if (c) {
        const [ago, amountUzs] = c;
        const start = day(ago + 30);
        await prisma.offlinePayment.create({
          data: {
            studentId: sp.id,
            groupId: g.id,
            month: start.toISOString().slice(0, 7),
            periodStart: start,
            periodEnd: day(ago),
            paidOn: start,
            amountUzs,
            markedById: parent.userId,
          },
        });
      }
      got.push((await app.inject({ method: "GET", url: `/api/me/children/${sp.id}`, headers: parent.headers })).json().payments.offline);
    }
    expect(got.map((o) => o.level)).toEqual(["overdue", "due", "none", "none", "none"]);
    const ymd = (n: number) => day(n).toISOString().slice(0, 10);
    expect(got[0]).toMatchObject({ feeUzs: 350_000, coveredUntil: ymd(15), history: [{ start: ymd(45), end: ymd(15), paidOn: ymd(45), amountUzs: 350_000 }] });
    // Qisman to'langan: davr yopiq hisoblanadi, tarixda haqiqiy summa turadi
    expect(got[2]).toMatchObject({ coveredUntil: ymd(-10), overdueDays: null, history: [{ amountUzs: 100_000 }] });
    expect(got[4]).toMatchObject({ coveredUntil: null, history: [] });
  });

  it("xodim ota-ona ko'rinishida istalgan o'quvchini ochadi; ruxsatsiz yordamchi, o'quvchi va begona ota-ona — yo'q", async () => {
    const child = await login(app, IDS[1]!, "Previewbek");
    const sp = await prisma.studentProfile.findUniqueOrThrow({ where: { userId: child.userId } });
    const t = await prisma.externalTest.create({ data: { source: "CSV", code: "E2E-PV", title: "Ochiq mock", questionCount: 1, publishedAt: new Date() } });
    const base = { testId: t.id, key: "name:p", name: "P", correct: 1, wrong: 0, blank: 0, score: 1, maxScore: 1, percent: 100, answers: "c" };
    const result = await prisma.externalResult.create({ data: { ...base, studentId: sp.id } });
    const status = async (url: string, headers: Record<string, string>) => (await app.inject({ method: "GET", url: `/api${url}`, headers })).statusCode;
    const URLS = ["/me/children-preview?q=Previewbek", `/me/children/${sp.id}`, `/me/external/${result.id}`];

    const owner = await login(app, STAFF.owner, "Ega", OWNER);
    const found = (await app.inject({ method: "GET", url: `/api${URLS[0]}`, headers: owner.headers })).json();
    expect(found).toMatchObject([{ id: sp.id, status: "APPROVED" }]);
    for (const u of URLS) expect(await status(u, owner.headers)).toBe(200);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: owner.userId } })).role).toBe("TEACHER");

    const a = await login(app, STAFF.assistant, "Yordamchi");
    const perms = (permissions: ("PARENTS" | "PAYMENTS")[]) => prisma.user.update({ where: { id: a.userId }, data: { role: "ASSISTANT", permissions } });
    await perms(["PARENTS"]);
    expect(await Promise.all(URLS.map((u) => status(u, a.headers)))).toEqual([403, 404, 404]);
    await perms(["PARENTS", "PAYMENTS"]);
    expect(await Promise.all(URLS.map((u) => status(u, a.headers)))).toEqual([200, 200, 200]);

    const other = await login(app, IDS[2]!, "Boshqa");
    const otherParent = await login(app, Number(parentTgId(IDS[2]!)), "Begona ota");
    for (const h of [other.headers, otherParent.headers]) expect(await Promise.all(URLS.map((u) => status(u, h)))).toEqual([403, 404, 404]);
    expect(await status("/me/app-url", other.headers)).toBe(403);
    expect(await status("/me/app-url", owner.headers)).toBe(200);
    await prisma.externalTest.delete({ where: { id: t.id } });
  });
});
