import {
  addMonths,
  monthBounds,
  tashkentToday,
  thisMonthRange,
  type ExpenseSum,
  type MonthIncome,
  type PaymentInsights,
  type TeacherStats,
} from "@onatili/shared";
import type { Page } from "@playwright/test";
import { goTo, settle } from "./panel";

// Statistika testlari uchun server javoblari: tasdiqlangan rasmlardagi sonlar va eng ogʻir holat

export const TODAY = tashkentToday();
export const THIS = thisMonthRange(TODAY);
export const PREV = addMonths(THIS.from, -1).slice(0, 7);
const MONTHS = [5, 4, 3, 2, 1, 0].map((k) => addMonths(THIS.from, -k).slice(0, 7));
export const money = (month: string, groupsUzs: number): MonthIncome => ({
  month,
  groupsUzs,
  onlineUzs: 0,
  essaysUzs: 0,
  essaysCount: 0,
  totalUzs: groupsUzs,
  otherMonths: [],
  left: { students: 0, amountUzs: 0 },
});
export const SPENT: ExpenseSum[] = [
  { group: "HELPERS", amountUzs: 800_000 },
  { group: "PARTNER", amountUzs: 500_000 },
  { group: "RENT", amountUzs: 400_000 },
];
const group = (name: string, rate: number | null) => ({ groupId: name, name, lessons: rate === null ? 0 : 12, rate, absent: 9, students: 8 });
export const STATS: TeacherStats = {
  month: TODAY.slice(0, 7),
  range: THIS,
  students: { total: 30, offline: 25, online: 0, noGroup: 5, unreviewed: 0, newThisMonth: 6, active: 9 },
  attendance: {
    rate: 91,
    lessons: 37,
    present: 269,
    late: 0,
    absent: 27,
    excused: 0,
    byGroup: [group("Du-Chor-Ju 14:00", 90), group("Du-Chor-Ju 9:00", 92), group("Se-Pay-Shan 16:00", 91), group("Yangi guruh", null)],
  },
  tests: { attempts: 0, avgPercent: null, weakTopics: [] },
  mocks: { attempts: 0, avgTotal: null, levels: [] },
  essays: { submitted: 11, checkedByTeacher: 1, checkedByAi: 2, avgScore: null, waiting: 17 },
  attention: [
    { userId: "u1", studentId: "s1", name: "Dilnoza Allayarova", group: "Du-Chor-Ju 14:00", reasons: ["Bu oy 2 marta kelmadi"] },
    { userId: "u2", studentId: "s2", name: "Islom Berdiyev", group: "Se-Pay-Shan 16:00", reasons: ["Bu oy 2 marta kelmadi"] },
    {
      userId: "u3",
      studentId: "s3",
      name: "Nodira Shodmonova",
      group: "Du-Chor-Ju 14:00",
      reasons: ["Bu oy 2 marta kelmadi", "Test natijasi past: oʻrtacha 41%"],
    },
  ],
  top: [],
  weeks: MONTHS.map((_, i) => ({ start: `2026-11-${String(2 + i * 4).padStart(2, "0")}`, lessons: i * 3, tests: i, essays: i * 2 })),
  income: {
    total: money(TODAY.slice(0, 7), 3_800_000),
    months: MONTHS.map((m, i) => money(m, i < 4 ? 0 : i === 4 ? 6_000_000 : 3_800_000)),
    last6: true,
    expenses: { total: [], months: MONTHS.map(() => []) },
    pay: { students: 12, paid: 7, debtors: 4, partial: 1, debtUzs: 2_200_000 },
    feeMissing: 0,
  },
};
export const FULL: TeacherStats = {
  ...STATS,
  students: { ...STATS.students, online: 2, unreviewed: 3 },
  tests: {
    attempts: 14,
    avgPercent: 72,
    weakTopics: [{ topicId: "t", title: "Fonetika va orfoepiya: unli va undosh tovushlar tasnifi", correctPercent: 38, answers: 21 }],
  },
  mocks: { attempts: 3, avgTotal: 52.4, levels: ["A+", "A", "B+", "B", "C+", "C", "—"].map((code, i) => ({ code, count: i % 3 })) },
  top: [{ userId: "u4", studentId: "s4", name: "Zilola Ergasheva", group: "Du-Chor-Ju 9:00", avgPercent: 94, tests: 3 }],
};

type Bar = [name: string, collectedUzs: number, debtUzs: number, debtors: number];
/** Tasdiqlangan rasmdagi guruhlar: 12 oʻquvchi, 6 000 000 dan 3 800 000 toʻlangan */
const BARS: Bar[] = [
  ["Du-Chor-Ju 14:00", 1_500_000, 500_000, 1],
  ["Se-Pay-Shan 16:00", 1_300_000, 700_000, 1],
  ["Du-Chor-Ju 9:00", 1_000_000, 1_000_000, 2],
];
const state = (collectedUzs: number, debtUzs: number) => ({ collectedUzs, debtUzs });
function payments(range = THIS): PaymentInsights {
  const day = (n: number, amountUzs: number) => ({ day: `${THIS.from.slice(0, 8)}${String(n).padStart(2, "0")}`, amountUzs });
  const one = range.from === THIS.from;
  const count = { students: 4, paid: 3, partial: 0, waiting: 0, free: 0 };
  return {
    month: TODAY.slice(0, 7),
    // Oy boshida ham bir xil diagramma chiqsin: kunlar butun oyda
    range: { ...range, to: monthBounds(TODAY.slice(0, 7)).end },
    whole: true,
    day: Number(TODAY.slice(8)),
    daysInMonth: 31,
    offline: {
      groups: BARS.map(([name, collectedUzs, debtUzs, debtors]) => ({
        ...{ groupId: name, name, feeUzs: 500_000, ...count, expectedUzs: 2_000_000 },
        ...{ collectedUzs, debtUzs, debtors },
      })),
      ...{ students: 12, paid: 7, partial: 1, debtors: 4, waiting: 0, free: 0, noStart: 0 },
      ...{ expectedUzs: 6_000_000, collectedUzs: 3_800_000, debtUzs: 2_200_000, waitingUzs: 0, feeMissing: 0, paidNoAmount: 0 },
      byState: { paid: state(3_500_000, 0), partial: state(300_000, 200_000), waiting: state(0, 0), debtors: state(0, 2_000_000) },
    },
    essays: { count: 0, collectedUzs: 0 },
    online: { due: 0, renewed: 0, lapsed: 0, expectedUzs: 0, collectedUzs: 0, pendingReceipts: 0, pendingUzs: 0 },
    income: money(TODAY.slice(0, 7), 3_800_000),
    total: { expectedUzs: 6_000_000, collectedUzs: 3_800_000, plannedCollectedUzs: 3_800_000, percent: 63, complete: true },
    forecast: one ? { endOfMonthUzs: 6_000_000, basis: "", nextMonthExpectedUzs: 6_000_000 } : null,
    days: { list: [day(8, 2_300_000), day(10, 500_000), day(14, 500_000), day(19, 500_000)], outsideUzs: 0 },
    history: [],
    debtors: [],
    partials: [],
  };
}
/** Hamma narsa bor va katta: 9 ta guruh, 100 mln dan oshgan, har kuni toʻlov, online obuna, narxsiz guruh, ketganlar */
export function crowded(): PaymentInsights {
  const p = payments();
  const list = Array.from({ length: 28 }, (_, i) => ({
    day: `${THIS.from.slice(0, 8)}${String(i + 1).padStart(2, "0")}`,
    amountUzs: ((i * 7) % 11) * 1_150_000,
  }));
  const groups = [...BARS, ...BARS, ...BARS].map(([name, got, debt, debtors], i) => ({
    ...{ groupId: `g${i}`, name: i === 4 ? "Milliy sertifikatga tayyorlov guruhi (kechki) 19:00" : name, feeUzs: i === 5 ? null : 500_000 },
    ...{ students: 20, paid: 15, partial: 1, waiting: 2, free: 1, expectedUzs: 9_000_000 },
    ...{ collectedUzs: i === 5 ? 0 : got * 9 + 50_000, debtUzs: i === 5 ? 0 : i === 6 ? 40_000 : debt * 3, debtors },
  }));
  return {
    ...p,
    offline: {
      ...p.offline,
      ...{
        groups,
        students: 180,
        paid: 132,
        partial: 3,
        debtors: 27,
        waiting: 14,
        free: 2,
        noStart: 2,
        waitingUzs: 7_000_000,
        feeMissing: 20,
        paidNoAmount: 3,
      },
      ...{ expectedUzs: 104_500_000, collectedUzs: 88_300_000, debtUzs: 13_350_000 },
      byState: { paid: state(87_400_000, 0), partial: state(900_000, 600_000), waiting: state(0, 0), debtors: state(0, 12_750_000) },
    },
    online: { due: 4, renewed: 3, lapsed: 1, expectedUzs: 600_000, collectedUzs: 540_000, pendingReceipts: 2, pendingUzs: 300_000 },
    income: {
      ...money(p.month, 88_300_000),
      onlineUzs: 540_000,
      essaysUzs: 45_000,
      otherMonths: [{ month: PREV, amountUzs: 1_500_000 }],
      left: { students: 3, amountUzs: 1_500_000 },
    },
    total: { ...p.total, expectedUzs: 105_100_000, collectedUzs: 88_885_000, percent: 84 },
    days: { list, outsideUzs: 1_500_000 },
  };
}

export const plain = (t: string | null) => (t ?? "").replace(/[\u00a0\s]+/g, " ");
export const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** Server oʻrniga: soʻralgan davrni qaytaradi, oʻtgan oydan boshlansa ikki oylik son bilan */
function answer(stats: TeacherStats, q: URLSearchParams): TeacherStats {
  const from = q.get("from") ?? `${PREV}-01`;
  if (from === THIS.from || !stats.income) return stats;
  const months = [money(PREV, 6_000_000), money(TODAY.slice(0, 7), 3_800_000)];
  const spent = stats.income.expenses?.total ?? [];
  const twice = spent.map((x) => ({ ...x, amountUzs: x.amountUzs * 2 }));
  return {
    ...stats,
    range: { from, to: q.get("to") ?? TODAY },
    income: { ...stats.income, last6: false, months, total: money(TODAY.slice(0, 7), 9_800_000), expenses: { total: twice, months: [spent, spent] } },
  };
}

/** Karta ichida kesilgan yoki chetga chiqqan yozuv boʻlmasin, diagrammadagi sonlar bir-biriga tegmasin */
export const messy = (page: Page) =>
  page.evaluate(() => {
    const out: string[] = [];
    const nums: { text: string; r: DOMRect }[] = [];
    for (const el of document.querySelectorAll<HTMLElement>("[data-testid^=pay-] *, [data-testid=stats-income] *")) {
      const r = el.getBoundingClientRect();
      const text = el.innerText?.trim();
      if (!r.width || el.children.length || !text) continue;
      if (r.right > innerWidth - 12 || r.left < 12 || el.scrollWidth > el.clientWidth + 1) out.push(`chet: ${text}`);
      if (el.closest("[data-testid=pay-days] button, [data-testid=pay-days] [aria-hidden]")) nums.push({ text, r });
    }
    nums.forEach((a, i) => {
      for (const b of nums.slice(i + 1))
        if (a.r.left < b.r.right && b.r.left < a.r.right && a.r.top < b.r.bottom - 4 && b.r.top < a.r.bottom - 4) out.push(`ustma-ust: ${a.text}, ${b.text}`);
    });
    return out;
  });

export async function open(page: Page, stats: TeacherStats, pay = payments()) {
  const asked: string[] = [];
  await page.route("**/api/admin/stats/payments?**", (r) => {
    const q = new URL(r.request().url()).searchParams;
    const from = q.get("from") ?? THIS.from;
    return r.fulfill({ json: from === THIS.from ? pay : payments({ from, to: q.get("to") ?? TODAY }) });
  });
  await page.route("**/api/admin/stats?**", (r) => {
    const q = new URL(r.request().url()).searchParams;
    asked.push(q.toString());
    return r.fulfill({ json: answer(stats, q) });
  });
  await settle(page);
  await goTo(page, "/statistika");
  return asked;
}

export const WITH_EXPENSES: TeacherStats = {
  ...STATS,
  income: STATS.income && { ...STATS.income, expenses: { total: SPENT, months: MONTHS.map((_, i) => (i > 3 ? SPENT : [])) } },
};

/** Oʻquvchisi va guruhi koʻp ustoz: uzun roʻyxatlar diagrammalarni pastga surib yubormasin */
export const LONG: TeacherStats = {
  ...FULL,
  attendance: { ...STATS.attendance, byGroup: Array.from({ length: 12 }, (_, i) => group(`${i % 2 ? "Se-Pay-Shan" : "Du-Chor-Ju"} ${8 + i}:00`, 95 - i)) },
  tests: {
    ...FULL.tests,
    weakTopics: ["Fonetika", "Sintaksis", "Morfologiya", "Imlo", "Leksika", "Uslub"].map((title, i) => ({
      topicId: title,
      title,
      correctPercent: 31 + i * 3,
      answers: 20,
    })),
  },
  top: ["Zilola Ergasheva", "Malika Tosheva", "Jasur Aliyev", "Umida Karimova", "Bekzod Rahimov"].map((name, i) => ({
    ...{ userId: name, studentId: name, name, group: "Du-Chor-Ju 9:00", avgPercent: 96 - i, tests: 3 },
  })),
  attention: Array.from({ length: 20 }, (_, i) => {
    const base = STATS.attention[i % 3];
    return {
      userId: `a${i}`,
      studentId: `a${i}`,
      name: `${base?.name ?? ""}${i > 2 ? ` ${i + 1}` : ""}`,
      group: base?.group ?? null,
      reasons: base?.reasons ?? [],
    };
  }),
};
