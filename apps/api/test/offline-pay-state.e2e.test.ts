import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { addDays, currentMonth, tashkentToday, type OfflinePayState } from "@onatili/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { dateCol } from "../src/billing/offline-period";
import { OWNER, createApp, login } from "./helpers";

const prisma = new PrismaClient();
const TG = { owner: 900000851, covered: 900000852, expired: 900000853, fresh: 900000854, free: 900000855, old: 900000856, noStart: 900000857 };
const TAG = "E2E-holat";
const today = tashkentToday();
const month = currentMonth();

type Who = Exclude<keyof typeof TG, "owner">;
/** Kutilgan holatlar: har biri proddagi haqiqiy vaziyat */
const EXPECTED: Record<Who, OfflinePayState> = {
  covered: "PAID", // davri o'tgan oyda boshlangan, bugunni qoplaydi (avval Tahlil uni qarzdor derdi)
  expired: "DUE", // davri 3 kun oldin tugagan
  fresh: "NEW", // 2 kun oldin boshlagan
  free: "FREE",
  old: "DEBTOR", // 10 kun oldin boshlagan, to'lamagan
  noStart: "NO_START",
};

async function cleanup() {
  await prisma.user.deleteMany({ where: { telegramId: { in: Object.values(TG).map(BigInt) } } });
  await prisma.group.deleteMany({ where: { name: { startsWith: TAG } } });
}

describe("offline to'lov holati hamma ekranda bir xil (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  let groupId = "";
  const id = {} as Record<Who, string>;
  const req = (method: "GET" | "POST" | "PATCH", url: string, payload?: object) => app.inject({ method, url: `/api${url}`, headers: H, payload });
  const ledger = async () => (await req("GET", `/admin/offline-payments?groupId=${groupId}&month=${month}`)).json();
  const pay = (who: Who, start: string, end: string, paidOn: string, amountUzs = 500_000) =>
    prisma.offlinePayment.create({
      data: { studentId: id[who], groupId, month: start.slice(0, 7), amountUzs, periodStart: dateCol(start), periodEnd: dateCol(end), paidOn: dateCol(paidOn) },
    });

  beforeAll(async () => {
    await cleanup();
    app = await createApp();
    H = (await login(app, TG.owner, "Ega", OWNER)).headers;
    groupId = (await prisma.group.create({ data: { name: `${TAG} guruh`, monthlyFeeUzs: 500_000 } })).id;
    for (const who of Object.keys(EXPECTED) as Who[]) {
      await login(app, TG[who], who, undefined, { paid: false });
      const startedOn = {
        covered: addDays(today, -60),
        expired: addDays(today, -60),
        fresh: addDays(today, -2),
        free: addDays(today, -60),
        old: addDays(today, -10),
      };
      const s = await prisma.studentProfile.findFirstOrThrow({ where: { user: { telegramId: BigInt(TG[who]) } } });
      id[who] = s.id;
      const start = who === "noStart" ? null : dateCol(startedOn[who]);
      await prisma.studentProfile.update({ where: { id: s.id }, data: { groupId, mode: "OFFLINE", startedOn: start } });
    }
    // O'tgan oyda boshlangan davr bugunni qoplaydi, pul shu oyda olingan
    await pay("covered", addDays(`${month}-01`, -2), addDays(today, 10), `${month}-01`);
    await pay("expired", addDays(today, -33), addDays(today, -3), addDays(today, -33));
  });
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
    await app?.close();
  });

  it("bepul belgisi: qarzdorlikdan chiqadi; juda kichik summa rad etiladi", async () => {
    const state = async () => (await ledger()).rows.find((r: { studentId: string }) => r.studentId === id.free).state;
    expect(await state()).toBe("DEBTOR");
    expect((await req("PATCH", `/admin/offline-payments/students/${id.free}/fee`, { feeUzs: 1 })).statusCode).toBe(400);
    expect((await req("PATCH", `/admin/offline-payments/students/${id.free}/fee`, { feeUzs: 0 })).statusCode).toBe(200);
    expect(await state()).toBe("FREE");
  });

  it("ro'yxat, o'quvchilar, tahlil va statistika bir xil holat beradi", async () => {
    const l = await ledger();
    const states = Object.fromEntries(l.rows.map((r: { studentId: string; state: string }) => [r.studentId, r.state]));
    const roster = (await req("GET", `/admin/roster?groupId=${groupId}`)).json();
    for (const who of Object.keys(EXPECTED) as Who[]) {
      expect(`${who}: ${states[id[who]]}`).toBe(`${who}: ${EXPECTED[who]}`);
      expect(roster.find((r: { studentId: string }) => r.studentId === id[who]).payState).toBe(EXPECTED[who]);
    }
    expect(l.totals).toMatchObject({ students: 6, paid: 1, debtors: 1, waiting: 2, free: 1, noStart: 1 });

    const d = (await req("GET", `/admin/stats/payments?month=${month}`)).json();
    const g = d.offline.groups.find((x: { groupId: string }) => x.groupId === groupId);
    expect(g).toMatchObject({ students: 6, paid: 1, debtors: 1, waiting: 2, free: 1, expectedUzs: 2_500_000 }); // bepul kutilmaydi
    const mine = d.debtors.filter((x: { studentId: string }) => Object.values(id).includes(x.studentId));
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ studentId: id.old, overdue: { days: 10 }, amountUzs: 500_000 });

    const stats = (await req("GET", `/admin/stats?month=${month}`)).json();
    expect(stats.income.offlineDebtors).toBe(d.offline.debtors);
    expect(stats.income.months[5]).toEqual(d.income);
  });

  it("pul davr boshlangan oyda hisoblanadi, shu oyda olingani izohda qoladi", async () => {
    const i = (await req("GET", `/admin/offline-payments/income?groupId=${groupId}&month=${month}`)).json();
    const expiredNow = addDays(today, -33).startsWith(month) ? 500_000 : 0;
    expect(i.totalUzs).toBe(expiredNow);
    expect(i.otherMonths).toEqual([{ month: addDays(`${month}-01`, -2).slice(0, 7), amountUzs: 500_000 }]);
  });

  it("to'lov oynasi: sanasi yo'q o'quvchida davr birinchi darsidan; oldindan to'lov kartada ko'rinadi", async () => {
    const first = addDays(today, -12);
    const a = await prisma.attendance.create({ data: { groupId, studentId: id.noStart, date: dateCol(first), status: "PRESENT" } });
    expect((await req("GET", `/admin/offline-payments/student/${id.noStart}`)).json().nextPeriodStart).toBe(first);
    const ahead = addDays(today, 60);
    const p = await pay("noStart", ahead, addDays(ahead, 30), today);
    const months = (await req("GET", `/admin/students/${id.noStart}`)).json().billing.offlineMonths;
    expect(months[0]).toMatchObject({ month: ahead.slice(0, 7), paid: true, paymentMonth: ahead.slice(0, 7) });
    await prisma.offlinePayment.delete({ where: { id: p.id } });
    await prisma.attendance.delete({ where: { id: a.id } });
  });

  it("chegirma narxi to'lov oynasiga va qarzga o'tadi", async () => {
    await req("PATCH", `/admin/offline-payments/students/${id.old}/fee`, { feeUzs: 250_000 });
    expect((await req("GET", `/admin/offline-payments/student/${id.old}`)).json().feeUzs).toBe(250_000);
    const d = (await req("GET", `/admin/stats/payments?month=${month}`)).json();
    expect(d.debtors.find((x: { studentId: string }) => x.studentId === id.old).amountUzs).toBe(250_000);
  });

  it("eslatma faqat tanlangan qarzdorga: yangi, muhlatdagi va bepul o'quvchiga bormaydi", async () => {
    expect((await req("POST", "/admin/offline-payments/remind", { groupId, studentIds: [id.fresh, id.expired, id.free] })).statusCode).toBe(409);
    expect((await req("POST", "/admin/offline-payments/remind", { groupId, studentIds: Object.values(id) })).json()).toMatchObject({ students: 1 });
    expect(await prisma.paymentFollowUp.findMany({ where: { studentId: { in: Object.values(id) } }, select: { studentId: true } })).toEqual([
      { studentId: id.old },
    ]);
  });
});
