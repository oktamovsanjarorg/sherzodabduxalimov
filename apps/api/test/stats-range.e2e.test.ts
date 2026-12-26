import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import {
  addDays,
  addMonths,
  currentMonth,
  type DateRange,
  type ExpenseRow,
  type ExpenseSum,
  monthBounds,
  type PaymentInsights,
  tashkentToday,
  type TeacherStats,
} from "@onatili/shared";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { dateCol } from "../src/billing/offline-period";
import { createApp, login, OWNER } from "./helpers";

const prisma = new PrismaClient();
const TG = { owner: 900012201, helper: 900012202, student: 900012203 };
const TAG = "E2E-davr";
const today = tashkentToday();
const month = currentMonth();
const first = `${month}-01`;
/** Uch oy oldingi, ikki oy oldingi va o'tgan oy */
const [m3, m2, m1] = [3, 2, 1].map((k) => addMonths(first, -k).slice(0, 7)) as [string, string, string];
const endOf = (m: string) => monthBounds(m).end;

const dropExpenses = () => prisma.expense.deleteMany({ where: { note: { startsWith: TAG } } });
async function cleanup() {
  await prisma.user.deleteMany({ where: { telegramId: { in: Object.values(TG).map(BigInt) } } });
  await prisma.group.deleteMany({ where: { name: { startsWith: TAG } } });
  await dropExpenses();
}

describe("Statistika davri va xarajatlar (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  let studentId = "";
  let userId = "";
  const req = (method: "GET" | "POST" | "PUT" | "DELETE", url: string, payload?: object, headers = H) =>
    app.inject({ method, url: `/api/admin${url}`, headers, payload });
  const q = (r: DateRange) => `from=${r.from}&to=${r.to}`;
  const stats = async (query: string, headers = H): Promise<TeacherStats> => (await req("GET", `/stats?${query}`, undefined, headers)).json();
  const income = async (r: DateRange) => {
    const x = (await stats(q(r))).income;
    if (!x) throw new Error("daromad yo'q");
    return x;
  };
  const insights = async (query: string): Promise<PaymentInsights> => (await req("GET", `/stats/payments?${query}`)).json();
  const pay = (m: string, paidOn: string, amountUzs: number) =>
    prisma.offlinePayment.create({
      data: { studentId, month: m, amountUzs, periodStart: dateCol(`${m}-01`), periodEnd: dateCol(endOf(m)), paidOn: dateCol(paidOn) },
    });

  beforeAll(async () => {
    await cleanup();
    app = await createApp();
    H = (await login(app, TG.owner, "Ega", OWNER)).headers;
    const group = await prisma.group.create({ data: { name: `${TAG} guruh`, monthlyFeeUzs: 500_000 } });
    userId = (await login(app, TG.student, "Oquvchi", undefined, { paid: false })).userId;
    const s = await prisma.studentProfile.findFirstOrThrow({ where: { userId } });
    studentId = s.id;
    await prisma.studentProfile.update({ where: { id: s.id }, data: { groupId: group.id, mode: "OFFLINE", startedOn: dateCol(`${m3}-01`) } });
  });
  beforeEach(async () => {
    await prisma.offlinePayment.deleteMany({ where: { studentId } });
    await prisma.payment.deleteMany({ where: { userId } });
    await dropExpenses();
  });
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
    await app?.close();
  });

  it("pul qaysi oy uchun boʻlsa oʻsha oyda; oylar va boʻlaklar yigʻindisi butun davrga teng", async () => {
    const all = { from: `${m3}-01`, to: endOf(m1) };
    const mid = `${m2}-15`;
    const before = await income(all);
    await pay(m3, `${m3}-10`, 500_000);
    await pay(m2, `${m3}-28`, 400_000); // oldindan: m2 ning 1-kuni sanaladi
    await pay(m1, first, 300_000); // kechikib, keyingi oyda: m1 ning oxirgi kuni
    const x = await income(all);
    expect(x.total.totalUzs - before.total.totalUzs).toBe(1_200_000);
    expect(x.last6).toBe(false);
    expect(x.months.map((m) => m.month)).toEqual([m3, m2, m1]);
    expect(x.months.map((m, i) => m.groupsUzs - (before.months[i]?.groupsUzs ?? 0))).toEqual([500_000, 400_000, 300_000]);
    const parts = [
      { from: all.from, to: mid },
      { from: addDays(mid, 1), to: endOf(m1) },
    ];
    const [a, b] = [await income(parts[0] as DateRange), await income(parts[1] as DateRange)];
    expect(a.total.totalUzs + b.total.totalUzs).toBe(x.total.totalUzs);
    expect(a.months.reduce((t, m) => t + m.totalUzs, 0)).toBe(a.total.totalUzs);
  });

  it("«Umumiy» va «Toʻlovlar tahlili» har qanday davrda bir xil", async () => {
    await pay(m2, `${m2}-10`, 500_000);
    await pay(m1, `${m1}-10`, 200_000);
    const ranges = [`from=${first}&to=${today}`, `from=${m2}-01&to=${today}`, `from=${m2}-05&to=${m1}-20`, `from=${m1}-01&to=${endOf(m1)}`, "range=all"];
    for (const query of ranges) {
      const [s, p] = [await stats(query), await insights(query)];
      expect(p.range, query).toEqual(s.range);
      expect(p.total.collectedUzs, query).toBe(s.income?.total.totalUzs);
      const { students, paid, debtors, partial, debtUzs } = p.offline;
      expect({ students, paid, debtors, partial, debtUzs }, query).toEqual(s.income?.pay);
      // «Guruhlar», «Kim toʻlagan» va «Toʻlov kunlari» shu sonlardan chetga chiqmaydi
      const sumBy = <T>(xs: T[], f: (x: T) => number) => xs.reduce((t, x) => t + f(x), 0);
      expect(
        sumBy(p.offline.groups, (g) => g.debtUzs),
        query,
      ).toBe(debtUzs);
      const states = Object.values(p.offline.byState);
      expect(
        sumBy(states, (x) => x.debtUzs),
        query,
      ).toBe(debtUzs);
      expect(sumBy(p.days.list, (x) => x.amountUzs) + p.days.outsideUzs, query).toBe(p.total.collectedUzs);
    }
  });

  it("kutilgan summa: toʻliq oylarda oylar yigʻindisi, yarim oyda aytilmaydi; prognoz faqat bitta oyda", async () => {
    const [a, b] = [await insights(`from=${m2}-01&to=${endOf(m2)}`), await insights(`from=${m1}-01&to=${endOf(m1)}`)];
    const both = await insights(`from=${m2}-01&to=${endOf(m1)}`);
    expect(both.offline.expectedUzs).toBe(a.offline.expectedUzs + b.offline.expectedUzs);
    expect(both.history.map((h) => h.expectedUzs)).toEqual([a.offline.expectedUzs, b.offline.expectedUzs]);
    expect(both.forecast).toBeNull();
    expect(a.forecast).not.toBeNull();
    const half = await insights(`from=${m2}-05&to=${endOf(m1)}`);
    expect(half).toMatchObject({ whole: false, forecast: null, total: { percent: null, expectedUzs: 0 } });
    // Eski panel butun oyni soʻraydi: javobi oʻsha oy davri bilan bir xil
    expect(await insights(`month=${m1}`)).toEqual(b);
  });

  it("Toshkent vaqti: kechqurun 23:30 dagi chek shu kuniki, 00:10 dagisi ertasiniki", async () => {
    const [last, next] = [endOf(m2), `${m1}-01`];
    const one = (r: DateRange) => income(r).then((x) => x.total.essaysUzs);
    const day = (d: string) => ({ from: d, to: d });
    const before = [await one(day(last)), await one(day(next))];
    const essay = (at: string, amountUzs: number) =>
      prisma.payment.create({ data: { userId, amountUzs, status: "APPROVED", method: "MANUAL", createdAt: new Date(at) } });
    await essay(`${last}T23:30:00+05:00`, 11_000);
    await essay(`${next}T00:10:00+05:00`, 22_000);
    expect([(await one(day(last))) - (before[0] ?? 0), (await one(day(next))) - (before[1] ?? 0)]).toEqual([11_000, 22_000]);
  });

  it("boʻsh davr: hammasi nol, xarajat qatori yoʻq", async () => {
    const s = await stats("from=2019-03-05&to=2019-04-10");
    expect(s.students).toMatchObject({ total: 0, newThisMonth: 0, active: 0 });
    expect(s.attendance.rate).toBeNull();
    expect(s.income).toMatchObject({ total: { totalUzs: 0 }, pay: { students: 0, debtors: 0, debtUzs: 0 }, expenses: { total: [], months: [[], []] } });
    expect((await insights("from=2019-03-05&to=2019-04-10")).total.collectedUzs).toBe(0);
  });

  it("notoʻgʻri davr rad etiladi, kelajak kesiladi", async () => {
    for (const bad of [
      "from=2026-02-30&to=2026-03-01",
      `from=${today}&to=${m1}-01`,
      `from=${addDays(today, 1)}&to=${addDays(today, 5)}`,
      "from=abc",
      "month=2026-13",
    ])
      expect((await req("GET", `/stats?${bad}`)).statusCode, bad).toBe(400);
    expect((await stats(`from=${first}&to=${endOf(month)}`)).range).toEqual({ from: first, to: today });
  });

  describe("xarajat", () => {
    const rent = (date: string, amount: number, more: object = {}) => ({
      date,
      category: "RENT",
      amount,
      currency: "UZS",
      note: `${TAG} ijara`,
      repeats: true,
      ...more,
    });
    const range = { from: `${m2}-01`, to: today };
    const rentOf = (list: ExpenseSum[] | undefined) => list?.find((x) => x.group === "RENT")?.amountUzs ?? 0;
    const spent = async () => ((await income(range)).expenses?.months ?? []).map(rentOf);
    const rows = async () => ((await req("GET", `/finance/expenses?${q(range)}`)).json() as ExpenseRow[]).filter((r) => r.note?.startsWith(TAG));

    it("har oylik xarajat ikki marta yozilmaydi va har oyda bir marta ayiriladi", async () => {
      const base = await spent();
      const key = `${TAG}-kalit-1`;
      const added = await Promise.all([1, 2, 3].map(() => req("POST", "/finance/expenses", rent(`${m2}-01`, 400_000, { key }))));
      expect(added.map((r) => r.statusCode)).toEqual([201, 201, 201]);
      expect(await prisma.expense.count({ where: { note: { startsWith: TAG } } })).toBe(1);
      expect((await spent()).map((x, i) => x - (base[i] ?? 0))).toEqual([400_000, 400_000, 400_000]);
      const x = await income(range);
      expect(rentOf(x.expenses?.total)).toBe(x.expenses?.months.reduce((t, m) => t + rentOf(m), 0));
      // Hisob-kitobdagi oy ham shu yozuvni koʻradi
      const list = (await req("GET", `/finance/expenses?month=${m1}`)).json() as ExpenseRow[];
      expect(list.filter((r) => r.note?.startsWith(TAG)).map((r) => r.date)).toEqual([`${m1}-01`]);
    });

    it("oʻzgartirish shu oydan, oʻtgan oylar oʻzgarmaydi; toʻxtatish va qaytarish", async () => {
      const base = await spent();
      await req("POST", "/finance/expenses", rent(`${m2}-01`, 400_000));
      const [old] = await rows();
      expect((await req("PUT", `/finance/expenses/${old?.id}`, rent(first, 450_000))).statusCode).toBe(200);
      expect((await spent()).map((x, i) => x - (base[i] ?? 0))).toEqual([400_000, 400_000, 450_000]);
      const now = (await rows()).find((r) => r.amount === 450_000);
      expect(now).toMatchObject({ repeats: true, since: first, until: null });
      // Shu oyda boshlangani joyida tuzatiladi: uchinchi yozuv paydo boʻlmaydi
      await req("PUT", `/finance/expenses/${now?.id}`, rent(first, 460_000));
      expect(await prisma.expense.count({ where: { note: { startsWith: TAG } } })).toBe(2);
      expect((await req("POST", `/finance/expenses/${now?.id}/stop`, {})).statusCode).toBe(200);
      expect((await prisma.expense.findUniqueOrThrow({ where: { id: now?.id } })).until).toEqual(dateCol(today));
      expect((await spent()).map((x, i) => x - (base[i] ?? 0))).toEqual([400_000, 400_000, 460_000]);
      await req("POST", `/finance/expenses/${now?.id}/stop`, { resume: true });
      expect((await prisma.expense.findUniqueOrThrow({ where: { id: now?.id } })).until).toBeNull();
    });

    it("kuni kelmagani ayirilmaydi, roʻyxatda koʻrinadi", async () => {
      const base = await spent();
      await req("POST", "/finance/expenses", rent(addDays(today, 1), 700_000));
      expect(await spent()).toEqual(base);
      const later = (await req("GET", "/finance/expenses/upcoming")).json() as ExpenseRow[];
      expect(later.filter((r) => r.note?.startsWith(TAG)).map((r) => r.date)).toEqual([addDays(today, 1)]);
    });

    it("toʻlovni koʻradigan yordamchi xarajatni koʻrmaydi", async () => {
      await req("POST", "/finance/expenses", rent(`${m2}-01`, 400_000));
      const a = await login(app, TG.helper, "Yordamchi");
      await prisma.user.update({ where: { id: a.userId }, data: { role: "ASSISTANT", permissions: ["PAYMENTS", "STATS"] } });
      const { headers } = await login(app, TG.helper, "Yordamchi");
      const s = await stats(q(range), headers);
      expect(s.income?.total).toBeDefined();
      expect(s.income?.expenses).toBeNull();
      for (const url of [`/finance/expenses?${q(range)}`, "/finance/expenses/upcoming"])
        expect((await req("GET", url, undefined, headers)).statusCode).toBe(403);
      expect((await req("POST", "/finance/expenses", rent(today, 1000), headers)).statusCode).toBe(403);
      expect((await req("POST", "/finance/expenses/x/stop", {}, headers)).statusCode).toBe(403);
    });
  });
});
