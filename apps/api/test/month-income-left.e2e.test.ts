import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { addDays, addMonths, currentMonth, periodEndFor, tashkentToday, type MonthIncome, type OfflineLedger, type PaymentInsights } from "@onatili/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { dateCol } from "../src/billing/offline-period";
import { OWNER, createApp, login, parentTgId } from "./helpers";

const prisma = new PrismaClient();
const TG = { owner: 900001501, stays: 900001502, removed: 900001503, blocked: 900001504, finished: 900001505 };
type Who = Exclude<keyof typeof TG, "owner">;
const WHO: Who[] = ["stays", "removed", "blocked", "finished"];
const TAG = "E2E-ketgan";
const month = currentMonth();
/** Hammasi ikki oy oldin to'lagan, keyin to'lamagan: hozir qarzdor */
const paidStart = addMonths(`${month}-01`, -2);
const paidMonth = paidStart.slice(0, 7);

async function cleanup() {
  const ids = Object.values(TG);
  await prisma.user.deleteMany({ where: { telegramId: { in: [...ids.map(BigInt), ...ids.map(parentTgId)] } } });
  await prisma.group.deleteMany({ where: { name: { startsWith: TAG } } });
}

describe("guruhdan chiqarilgan, bloklangan va tugatgan o'quvchi tushumda (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  let groupId = "";
  const id = {} as Record<Who, string>;
  const req = (method: "GET" | "POST" | "DELETE", url: string, payload?: object) => app.inject({ method, url: `/api${url}`, headers: H, payload });
  const get = async <T>(url: string): Promise<T> => (await req("GET", url)).json();
  const income = (m: string, group = "") => get<MonthIncome>(`/admin/offline-payments/income?month=${m}&groupId=${group}`);
  const ledger = (m: string) => get<OfflineLedger>(`/admin/offline-payments?groupId=${groupId}&month=${m}`);
  const insights = (m: string) => get<PaymentInsights>(`/admin/stats/payments?month=${m}`);
  const line = (d: PaymentInsights) => d.offline.groups.find((g) => g.groupId === groupId);
  const statDebtors = async () => (await get<{ income: { offlineDebtors: number } }>(`/admin/stats?month=${month}`)).income.offlineDebtors;
  const who = (rows: { studentId: string }[]) => WHO.filter((w) => rows.some((r) => r.studentId === id[w]));

  let before: { debtors: number; expected: number; left: MonthIncome["left"]; total: number; stat: number };

  beforeAll(async () => {
    await cleanup();
    app = await createApp();
    H = (await login(app, TG.owner, "Ega", OWNER)).headers;
    groupId = (await prisma.group.create({ data: { name: `${TAG} guruh`, monthlyFeeUzs: 500_000 } })).id;
    for (const w of WHO) {
      await login(app, TG[w], w, undefined, { paid: false });
      const s = await prisma.studentProfile.findFirstOrThrow({ where: { user: { telegramId: BigInt(TG[w]) } } });
      id[w] = s.id;
      await prisma.studentProfile.update({ where: { id: s.id }, data: { groupId, mode: "OFFLINE", startedOn: dateCol(paidStart) } });
      await prisma.offlinePayment.create({
        data: {
          studentId: s.id,
          groupId,
          month: paidMonth,
          amountUzs: 500_000,
          periodStart: dateCol(paidStart),
          periodEnd: dateCol(periodEndFor(paidStart, 1)),
          paidOn: dateCol(paidStart),
        },
      });
    }
    const [d, past, stat] = await Promise.all([insights(month), income(paidMonth), statDebtors()]);
    before = { debtors: d.debtors.length, expected: d.offline.expectedUzs, left: past.left, total: past.totalUzs, stat };
    expect(who(d.debtors)).toEqual(WHO);
    expect(who((await ledger(month)).rows)).toEqual(WHO);

    expect((await req("DELETE", `/admin/groups/${groupId}/students/${id.removed}`)).statusCode).toBe(200);
    expect((await req("POST", `/admin/offline-payments/students/${id.finished}/finish`)).statusCode).toBe(200);
    // Bloklangan o'quvchi guruhda qolib ketgan holat
    await prisma.user.updateMany({ where: { telegramId: BigInt(TG.blocked) }, data: { isBlocked: true } });
  });
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
    await app?.close();
  });

  it("o'tgan to'lovi o'sha oy tushumida qoladi", async () => {
    expect((await income(paidMonth)).totalUzs).toBe(before.total);
    expect((await income(paidMonth, groupId)).totalUzs).toBe(2_000_000);
    const past = (await ledger(paidMonth)).rows;
    expect(who(past)).toEqual(WHO);
    expect(past.every((r) => r.paid)).toBe(true);
  });

  it("qarzdorlarga va kutilgan tushumga kirmaydi: To'lovlar, Tahlil, Statistika", async () => {
    const l = await ledger(month);
    expect(who(l.rows)).toEqual(["stays"]);
    expect(l.totals).toMatchObject({ students: 1, debtors: 1 });
    const d = await insights(month);
    expect(who(d.debtors)).toEqual(["stays"]);
    expect(d.debtors).toHaveLength(before.debtors - 3);
    expect(before.expected - d.offline.expectedUzs).toBe(1_500_000);
    expect(line(d)).toMatchObject({ students: 1, expectedUzs: 500_000 });
    expect(await statDebtors()).toBe(before.stat - 3);
  });

  it("eslatma faqat guruhda o'qiyotganga ketadi", async () => {
    expect((await req("POST", "/admin/offline-payments/remind", { groupId })).json()).toMatchObject({ students: 1 });
  });

  it("umumiy son bilan guruhlar yig'indisi farqi aniq ko'rinadi", async () => {
    const d = await insights(paidMonth);
    expect(line(d)).toMatchObject({ students: 1, collectedUzs: 500_000 });
    expect(d.income.left.students - before.left.students).toBe(3);
    expect(d.income.left.amountUzs - before.left.amountUzs).toBe(1_500_000);
    expect(d.offline.groups.reduce((t, g) => t + g.collectedUzs, 0) + d.income.left.amountUzs).toBe(d.income.groupsUzs);
    const now = await insights(month);
    expect(now.history.find((h) => h.month === paidMonth)).toMatchObject({ collectedUzs: d.income.groupsUzs, left: d.income.left });
  });

  it("ro'yxatga keyin kiritilgan o'quvchi o'tgan oyda yo'qolib qolmaydi", async () => {
    // Hisob bugun ochilgan, lekin ikki oy oldin boshlagan va to'lagan
    const u = await prisma.user.findFirstOrThrow({ where: { telegramId: BigInt(TG.stays) } });
    expect(u.createdAt.toISOString().slice(0, 7) >= addDays(tashkentToday(), -2).slice(0, 7)).toBe(true);
    expect(line(await insights(paidMonth))).toMatchObject({ students: 1, paid: 1 });
  });
});
