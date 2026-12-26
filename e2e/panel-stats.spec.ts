import {
  addMonths,
  type ExpenseRow,
  type ExpenseSum,
  monthBounds,
  type MonthIncome,
  rangeTitle,
  tashkentToday,
  thisMonthRange,
  type TeacherStats,
} from "@onatili/shared";
import { expect, test, type Page } from "@playwright/test";
import { goTo, openPanel, settle } from "./panel";

const SHOTS = process.env.SHOTS ?? "e2e/.results/stats";

// Statistika (panel-12, tolov-2): davr tepada tanlanadi, xarajat boʻlsa «Qoʻlingizda qoldi»; bitta ixcham karta, boʻsh kartalar bitta gapda, maʼlumot chiqsa karta qaytadi

const TODAY = tashkentToday();
const THIS = thisMonthRange(TODAY);
const PREV = addMonths(THIS.from, -1).slice(0, 7);
const MONTHS = [5, 4, 3, 2, 1, 0].map((k) => addMonths(THIS.from, -k).slice(0, 7));
const money = (month: string, groupsUzs: number): MonthIncome => ({
  month,
  groupsUzs,
  onlineUzs: 0,
  essaysUzs: 0,
  essaysCount: 0,
  totalUzs: groupsUzs,
  otherMonths: [],
  left: { students: 0, amountUzs: 0 },
});
const SPENT: ExpenseSum[] = [
  { group: "HELPERS", amountUzs: 800_000 },
  { group: "PARTNER", amountUzs: 500_000 },
  { group: "RENT", amountUzs: 400_000 },
];
const group = (name: string, rate: number | null) => ({ groupId: name, name, lessons: rate === null ? 0 : 12, rate, absent: 9, students: 8 });
const STATS: TeacherStats = {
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
    partials: { students: 2, restUzs: 350_000 },
    offlineDebtors: 6,
    feeMissing: 0,
  },
};
const FULL: TeacherStats = {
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

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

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

async function open(page: Page, stats: TeacherStats) {
  const asked: string[] = [];
  await page.route("**/api/admin/stats?**", (r) => {
    const q = new URL(r.request().url()).searchParams;
    asked.push(q.toString());
    return r.fulfill({ json: answer(stats, q) });
  });
  await settle(page);
  await goTo(page, "/statistika");
  return asked;
}

for (const width of [320, 360, 375, 393, 412, 430, 1440]) {
  test(`${width}: statistika — ixcham karta, boʻsh kartalar oʻrniga bitta gap`, async ({ browser }) => {
    const page = await openPanel(browser, { width, height: width === 1440 ? 900 : 844 });
    await open(page, STATS);
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { level: 1, name: "Statistika" })).toBeVisible();
    await expect(page.getByTestId("stats-summary")).toContainText("30 ta: 25 guruhda, 5 guruhsiz");
    await expect(main).toContainText("Du-Chor-Ju 14:00, bu oy 2 marta kelmadi");
    await expect(main).toContainText("Bu oy hali maʼlumot yoʻq: qiyin mavzular, sinov natijalari, eng yaxshi natijalar.");
    for (const gone of ["Qiyin mavzular", "Sinov natijalari", "Eng yaxshi natijalar"]) await expect(main.getByRole("heading", { name: gone })).toHaveCount(0);
    await expect(main.getByRole("heading", { name: "Haftalik faollik" })).toBeVisible();
    await expect(main).not.toContainText(/offline|mock|Yangi guruh/i);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `${SHOTS}/umumiy-${width}.png`, fullPage: width === 1440 });

    await expect(main.getByRole("button", { name: /Oldingi oy|Keyingi oy/ })).toHaveCount(0);

    await main.getByRole("radio", { name: "Toʻlovlar tahlili" }).click();
    await settle(page);
    await expect(page).toHaveURL(/tab=pay/);
    // Faqat son va diagramma: qarzdorlar roʻyxati va tugmalari Toʻlovlarda
    await expect(main.getByRole("heading", { name: "Guruhlar", exact: true })).toBeVisible();
    await expect(main.getByRole("button", { name: /eslat|Toʻladi|Sababi|Qoʻngʻiroq/ })).toHaveCount(0);
    await expect(main).not.toContainText(/offline/i);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `${SHOTS}/tolov-${width}.png` });
    await page.context().close();
  });
}

test("statistika: maʼlumot chiqsa kartalar qaytadi", async ({ browser }) => {
  const page = await openPanel(browser, { width: 320, height: 844 });
  await open(page, FULL);
  const main = page.getByRole("main");
  for (const name of ["Qiyin mavzular", "Sinov natijalari", "Eng yaxshi natijalar"]) await expect(main.getByRole("heading", { name })).toBeVisible();
  await expect(main).not.toContainText("Bu oy hali maʼlumot yoʻq");
  await expect(page.getByTestId("stats-summary")).toContainText("30 ta: 25 guruhda, 2 online, 5 guruhsiz, 3 koʻrib chiqilmagan");
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  await page.screenshot({ path: `${SHOTS}/toliq-320.png`, fullPage: true });
  await page.context().close();
});

const plain = (t: string | null) => (t ?? "").replace(/[\u00a0\s]+/g, " ");
const WITH_EXPENSES: TeacherStats = {
  ...STATS,
  income: STATS.income && { ...STATS.income, expenses: { total: SPENT, months: MONTHS.map((_, i) => (i > 3 ? SPENT : [])) } },
};

for (const width of [320, 360, 375, 393, 412, 430, 1440]) {
  test(`${width}: davr tanlanadi, «Qoʻlingizda qoldi» shu davrdan`, async ({ browser }) => {
    const page = await openPanel(browser, { width, height: width === 1440 ? 900 : 844 });
    const asked = await open(page, WITH_EXPENSES);
    const main = page.getByRole("main");
    const detail = page.getByTestId("income-detail");
    const shot = (name: string) => page.screenshot({ path: `${SHOTS}/${name}-${width}.png`, fullPage: name !== "davr" });
    await expect(main).toContainText(rangeTitle(THIS, TODAY));
    await expect.poll(async () => plain(await detail.textContent())).toContain("Ijara− 400 000 soʻmQoʻlingizda qoldi2 100 000 soʻm");
    await expect(main).toContainText("Oxirgi 6 oy");
    await shot("shu-oy");

    await main.getByRole("radio", { name: "Boshqa davr" }).click();
    const sheet = page.getByRole("dialog", { name: "Davrni belgilang" });
    await sheet.getByRole("button", { name: /^Boshi/ }).click();
    await sheet.getByRole("button", { name: "Oldingi oy" }).click();
    await sheet.getByRole("button", { name: /, 1-/ }).click();
    await sheet.getByRole("button", { name: /^Oxiri/ }).click();
    await expect(sheet.getByRole("button", { name: "Keyingi oy" })).toBeDisabled();
    await shot("davr");
    await sheet.getByRole("button", { name: "Koʻrsatish" }).click();
    await expect(sheet).toHaveCount(0);

    const title = rangeTitle({ from: `${PREV}-01`, to: TODAY }, TODAY);
    await expect(main.getByRole("radio", { name: "Boshqa davr" })).toBeChecked();
    await expect(main).toContainText("Tanlangan davr");
    await expect(detail).toContainText(title);
    await expect.poll(async () => plain(await detail.textContent())).toContain("Qoʻlingizda qoldi6 400 000 soʻm");
    expect(asked.at(-1)).toBe(`from=${PREV}-01&to=${TODAY}`);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await shot("tanlangan");

    // Ustun bosilsa oʻsha oy, qayta bosilsa butun davr
    const bar = page.getByTestId("stats-income").getByRole("button", { name: /Guruhlar \(oylik\)/ });
    await bar.first().dispatchEvent("click");
    await expect(detail).toContainText(rangeTitle({ from: `${PREV}-01`, to: monthBounds(PREV).end }, TODAY));
    await bar.first().dispatchEvent("click");
    await expect(detail).toContainText(title);

    // Davr «Toʻlovlar tahlili»ga ham oʻtadi va qaytganda turadi
    const pay = page.waitForRequest((r) => r.url().includes("/admin/stats/payments?"));
    await main.getByRole("radio", { name: "Toʻlovlar tahlili" }).click();
    expect(new URL((await pay).url()).search).toBe(`?from=${PREV}-01&to=${TODAY}`);
    await settle(page);
    await expect(main).toContainText(title);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await shot("tahlil");
    await main.getByRole("radio", { name: "Umumiy", exact: true }).click();
    await expect(detail).toContainText(title);
    await main.getByRole("radio", { name: "Shu oy" }).click();
    await expect(detail).toContainText(rangeTitle(THIS, TODAY));
    await page.context().close();
  });
}

for (const width of [320, 390]) {
  test(`${width}: Statistikadan xarajat yozish, oʻzgartirish va toʻxtatish`, async ({ browser }) => {
    // Klaviatura ochiq turgandagi balandlik
    const page = await openPanel(browser, { width, height: 844 });
    const rows: ExpenseRow[] = [];
    const since = `${PREV}-05`;
    const row = { id: "x1", category: "RENT", amount: 400_000, currency: "UZS", provider: null, note: "Xona", amountUzs: 400_000, author: null } as const;
    const sent: { method: string; path: string; body: Record<string, unknown> | null }[] = [];
    await page.route("**/api/admin/finance/expenses**", (r) => {
      const req = r.request();
      const path = new URL(req.url()).pathname.replace("/api/admin/finance/expenses", "");
      if (req.method() === "GET") return r.fulfill({ json: path ? [] : rows });
      sent.push({ method: req.method(), path, body: req.postDataJSON() });
      if (!path) rows.push({ ...row, date: since, repeats: true, since, until: null });
      return r.fulfill({ json: { ok: true } });
    });
    await open(page, STATS);
    const main = page.getByRole("main");
    // Xarajat yoʻq: ayirma qatorlari ham, «Qoʻlingizda qoldi» ham yoʻq
    await expect(page.getByTestId("income-detail")).toContainText("Jami:");
    await expect(page.getByTestId("income-detail")).not.toContainText("Qoʻlingizda qoldi");
    await main.getByRole("button", { name: /^Xarajat qoʻshish/ }).click();
    const add = page.getByRole("dialog", { name: "Xarajat qoʻshish" });
    await add.getByRole("radio", { name: "Ijara" }).click();
    await page.screenshot({ path: `${SHOTS}/xarajat-${width}.png` });
    await add.getByLabel("Summa (soʻm)").fill("400000");
    await page.setViewportSize({ width, height: 480 });
    await add.getByLabel("Izoh").fill("Xona");
    await page.screenshot({ path: `${SHOTS}/xarajat-klaviatura-${width}.png` });
    await add.getByRole("button", { name: /saqlash/ }).click();
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toMatchObject({ method: "POST", body: { category: "RENT", amount: 400_000, currency: "UZS", repeats: true, date: TODAY, note: "Xona" } });
    expect(sent[0]?.body?.key).toBeTruthy();

    await page.setViewportSize({ width, height: 844 });
    await main.getByRole("button", { name: /^Xarajat qoʻshish/ }).click();
    const list = page.getByRole("dialog", { name: "Xarajatlar" });
    await expect(list).toContainText("Har oy 5-kuni, Xona");
    await page.screenshot({ path: `${SHOTS}/xarajatlar-${width}.png` });
    await list.getByRole("button", { name: /^Ijara/ }).click();
    const edit = page.getByRole("dialog", { name: "Xarajatni oʻzgartirish" });
    await expect(edit).toContainText("oldingi oylar oʻzgarmaydi");
    await page.screenshot({ path: `${SHOTS}/xarajat-tahrir-${width}.png` });
    await edit.getByRole("button", { name: "Toʻxtatish" }).click();
    await expect.poll(() => sent.at(-1)).toMatchObject({ method: "POST", path: "/x1/stop", body: { resume: false } });
    await page.getByRole("button", { name: "Qaytarish" }).click();
    await expect.poll(() => sent.at(-1)).toMatchObject({ path: "/x1/stop", body: { resume: true } });
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.context().close();
  });
}
