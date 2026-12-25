import type { TeacherStats } from "@onatili/shared";
import { expect, test, type Page } from "@playwright/test";
import { goTo, openPanel, settle } from "./panel";

// Statistika (panel-12): bitta ixcham karta, boʻsh kartalar bitta gapda, maʼlumot chiqsa karta qaytadi

const MONTHS = ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"];
const group = (name: string, rate: number | null) => ({ groupId: name, name, lessons: rate === null ? 0 : 12, rate, absent: 9, students: 8 });
const STATS: TeacherStats = {
  month: "2026-12",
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
    months: MONTHS.map((month, i) => ({
      month,
      groupsUzs: i * 1_500_000,
      onlineUzs: i * 90_000,
      essaysUzs: i * 20_000,
      totalUzs: i * 1_610_000,
      essaysCount: i,
      otherMonths: [],
      left: { students: 0, amountUzs: 0 },
    })),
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

async function open(page: Page, stats: TeacherStats) {
  const asked: string[] = [];
  await page.route("**/api/admin/stats?**", (r) => {
    asked.push(new URL(r.request().url()).searchParams.get("month") ?? "");
    return r.fulfill({ json: stats });
  });
  await settle(page);
  await goTo(page, "/statistika");
  return asked;
}

for (const width of [320, 390, 1440]) {
  test(`${width}: statistika — ixcham karta, boʻsh kartalar oʻrniga bitta gap`, async ({ browser }) => {
    const page = await openPanel(browser, { width, height: width === 1440 ? 900 : 844 });
    const asked = await open(page, STATS);
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { level: 1, name: "Statistika" })).toBeVisible();
    await expect(page.getByTestId("stats-summary")).toContainText("30 ta: 25 guruhda, 5 guruhsiz");
    await expect(main).toContainText("Du-Chor-Ju 14:00, bu oy 2 marta kelmadi");
    await expect(main).toContainText("Bu oy hali maʼlumot yoʻq: qiyin mavzular, sinov natijalari, eng yaxshi natijalar.");
    for (const gone of ["Qiyin mavzular", "Sinov natijalari", "Eng yaxshi natijalar"]) await expect(main.getByRole("heading", { name: gone })).toHaveCount(0);
    await expect(main.getByRole("heading", { name: "Haftalik faollik" })).toBeVisible();
    await expect(main).not.toContainText(/offline|mock|Yangi guruh/i);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `e2e/.results/stats/umumiy-${width}.png`, fullPage: width === 1440 });

    // Oyni almashtirish: joriy oyda «keyingi» yoʻq, orqaga oʻtgach chiqadi
    await expect(main.getByRole("button", { name: "Keyingi oy" })).toHaveCount(0);
    await main.getByRole("button", { name: "Oldingi oy" }).click();
    await main.getByRole("button", { name: "Keyingi oy" }).click();
    await expect.poll(() => asked.length).toBeGreaterThanOrEqual(2);
    expect(asked[1]).not.toBe(asked[0]);

    await main.getByRole("radio", { name: "Toʻlovlar tahlili" }).click();
    await settle(page);
    await expect(page).toHaveURL(/tab=pay/);
    await expect(main).toContainText("Qarzdorlar (");
    await expect(main).not.toContainText(/offline/i);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `e2e/.results/stats/tolov-${width}.png` });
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
  await page.screenshot({ path: "e2e/.results/stats/toliq-320.png", fullPage: true });
  await page.context().close();
});
