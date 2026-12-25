import { expect, test, type Locator, type Page } from "@playwright/test";
import type { EssayBand, Me, MyToday, TodayResult } from "@onatili/shared";
import { APP_SIZES, overflowX, shot, signUpStudent, sizedPage } from "./app";

// R-04b: "Bugun" (maket ilova-02). Yangi o'quvchi holati haqiqiy API bilan; guruh o'quvchisi holatlari uchun
// GET /me/today javobi testda beriladi (shakli packages/shared MyToday; API tomoni apps/api/test/today.e2e.test.ts da).

const TODAY = "2026-12-18";
const ESSAY: TodayResult = {
  kind: "ESSAY",
  id: "essay-teacher",
  title: "Texnologiya inson muloqotini boyitadimi yoki kambagʻallashtiradimi?",
  date: `${TODAY}T09:10:00.000Z`,
  source: "TEACHER",
  score: 21,
  max: 24,
  groupEssay: false,
};
const AI_ESSAY: TodayResult = {
  ...ESSAY,
  id: "essay-ai",
  title: "Kitob oʻqish odat boʻlishi kerakmi?",
  date: "2026-12-17T10:00:00.000Z",
  source: "AI",
  score: 17.5,
};
const TEST: TodayResult = {
  kind: "TEST",
  id: "test-1",
  title: "Milliy sinov",
  date: "2026-12-14T05:00:00.000Z",
  takenAt: "2026-12-13T04:00:00.000Z",
  grade: "B+",
  scaledScore: 52.4,
  percent: 71,
  rank: 41,
  participants: 216,
  testOnly: false,
};
const BASE: MyToday = {
  date: TODAY,
  group: { name: "Du-Chor-Ju 14:00", schedule: "Du-Chor-Ju 14:00" },
  main: { kind: "WRITE_ESSAY" },
  essay: { sentToday: 0, aiLeft: 2, aiDailyLimit: 2, trialUsed: false },
  lastLesson: { date: "2026-12-17", status: "PRESENT", grade: 5, note: null },
  results: [AI_ESSAY, TEST],
  payment: { state: "PAID", level: "none", feeUzs: 350000, coveredUntil: "2027-01-04", daysLeft: 17, overdueDays: null },
  hasLessons: false,
};
const SOON: MyToday["payment"] = { state: "PAID", level: "soon", feeUzs: 350000, coveredUntil: "2026-12-22", daysLeft: 3, overdueDays: null };
const GROUPS = ["Topshiriq", "Topshiriq", "Topshiriq", "Yaxlitlik", "Yaxlitlik", "Yaxlitlik", "Savod", "Savod", "Uslub", "Uslub", "Lugʻat", "Lugʻat"];
const bands = (scores: number[]): EssayBand[] =>
  scores.map((score, i) => ({ key: `k${i}` as EssayBand["key"], label: "", group: GROUPS[i] ?? "", score, max: 2 }));
const RECORDS = [5, 4, 5, 0, 4, 5, 4, 5].map((g, i) => ({
  date: `2026-12-${String(17 - i * 2).padStart(2, "0")}`,
  status: g ? "PRESENT" : "ABSENT",
  grade: g || null,
  note: null,
}));

/** Guruh o'quvchisi: kirish javobidagi foydalanuvchi va "Bugun" javobi testda beriladi */
async function asGroupStudent(page: Page, today: MyToday, trial: Partial<Me["trial"]> = {}) {
  const student = (me: Me): Me => ({
    ...me,
    offlineGroup: { name: "Du-Chor-Ju 14:00" },
    parentStatus: "APPROVED",
    trial: { limited: false, accepted: true, paid: true, used: [], ...trial },
  });
  await page.route("**/api/auth/telegram", async (route) => {
    const res = await route.fetch();
    const body = (await res.json()) as { user: Me };
    await route.fulfill({ response: res, json: { ...body, user: student(body.user) } });
  });
  await page.route("**/api/me", async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, json: student((await res.json()) as Me) });
  });
  await page.route("**/api/me/today", (route) => route.fulfill({ json: today }));
  await page.route("**/api/me/attendance", (route) =>
    route.fulfill({ json: { group: today.group, counts: { PRESENT: 7, LATE: 0, ABSENT: 1, EXCUSED: 0 }, records: RECORDS } }),
  );
  await page.route("**/api/essays", (route) =>
    route.fulfill({
      json: [
        {
          id: ESSAY.id,
          mode: "TEACHER",
          prompt: ESSAY.title,
          status: "REVIEWED",
          score: { total: 21, max: 24 },
          source: "TEACHER",
          bands: bands([2, 2, 1.5, 2, 2, 1.5, 1.5, 1, 2, 1.5, 2, 2]),
          groupEssay: false,
          createdAt: ESSAY.date,
        },
      ],
    }),
  );
  await signUpStudent(page, "Dilnoza");
}

const hero = (page: Page) => page.getByTestId("today-hero");
const path = (page: Page) => new URL(page.url()).pathname;

test("yangi o'quvchi: bitta bepul esse, to'liq ochish qadamlari, guruhga yozilish", async ({ page }) => {
  await signUpStudent(page, "Jasur");
  await expect(page.getByRole("heading", { name: "Salom, Jasur" })).toBeVisible();
  await expect(page.getByText("Hozircha sinov rejimidasiz")).toBeVisible();
  await expect(hero(page)).toHaveAttribute("data-kind", "TRIAL");
  await expect(hero(page)).toContainText("Bitta bepul tekshiruvingiz bor");
  const steps = page.getByTestId("today-steps");
  await expect(steps).toContainText("1 / 3");
  // Bajarilgan qadam (ism) pastda, tepada hozir qilish mumkin bo'lgan ish
  await expect(steps.getByRole("listitem")).toHaveText([/Ota-onangizni ulang/, /Ustoz tasdigʻi/, /Ism-familiya.*Jasur Sinovchi/]);
  await expect(page.getByTestId("today-join")).toContainText("Guruhga yozilmoqchimisiz?");
  // Guruhsiz: dars va natija kartasi yo'q
  await expect(page.getByTestId("today-lesson")).toHaveCount(0);
  await expect(page.getByTestId("today-results")).toHaveCount(0);
  await hero(page).getByRole("button", { name: "Esse yuborish" }).click();
  await expect.poll(() => path(page)).toBe("/esse/yangi");
});

test("oddiy kun: esse yuborish, oxirgi dars, natijalarda AI qalamda va sinov darajasi", async ({ page }) => {
  await asGroupStudent(page, BASE);
  await expect(page.getByText("Du-Chor-Ju 14:00 guruhi")).toBeVisible();
  await expect(hero(page)).toHaveAttribute("data-kind", "WRITE_ESSAY");
  await expect(hero(page)).toContainText("Bugun 2 ta bepul tekshiruv bor");
  const lesson = page.getByTestId("today-lesson");
  await expect(lesson).toContainText("Kecha keldingiz, baho 5");
  await expect(lesson).toContainText("Payshanba, 17-dekabr. Shu oyda 8 ta darsdan 7 tasiga keldingiz.");
  const strip = lesson.getByRole("img", { name: "Oxirgi 8 darsdan 7 tasiga keldingiz" });
  await expect(strip.locator("[data-status=absent]")).toHaveCount(1);
  const rows = page.getByTestId("today-results").getByRole("listitem");
  await expect(rows).toHaveCount(2);
  // AI taxmini hech qachon ustoz bahosidek ko'rinmaydi
  await expect(rows.nth(0)).toContainText("AI taxmini, kecha");
  await expect(rows.nth(0).getByRole("img", { name: "AI taxmini: 17,5 / 24" })).toHaveAttribute("data-variant", "ai");
  await expect(rows.nth(1)).toContainText("Milliy sinov, 13-dekabr");
  await expect(rows.nth(1)).toContainText("216 kishidan 41-oʻrin");
  await expect(rows.nth(1).locator("[data-grade]")).toHaveText("B+");
  await expect(page.getByTestId("today-payment")).toHaveCount(0);
  await expect(page.getByTestId("today-steps")).toHaveCount(0);
  await rows.nth(1).getByRole("button").click();
  await expect.poll(() => path(page)).toBe("/sinov/test-1");
});

test("yangi natija: ustoz bahosi siyohda, 12 band, Esse tabida belgi, to'lov ogohlantirishi", async ({ page }) => {
  await asGroupStudent(page, {
    ...BASE,
    main: { kind: "NEW_RESULT", result: ESSAY },
    results: [ESSAY, AI_ESSAY, TEST],
    payment: SOON,
  });
  await expect(hero(page)).toHaveAttribute("data-kind", "NEW_ESSAY");
  await expect(hero(page)).toContainText("Ustoz essengizni tekshirdi");
  await expect(hero(page).getByRole("img", { name: "Ustoz bahosi: 21 / 24" })).toHaveAttribute("data-variant", "ink");
  await expect(
    hero(page)
      .getByRole("img", { name: /12 band boʻyicha ball, jami 21 \/ 24/ })
      .locator("i"),
  ).toHaveCount(12);
  // Asosiy blokdagi esse ro'yxatda takrorlanmaydi
  await expect(page.getByTestId("today-results").getByRole("listitem")).toHaveCount(2);
  await expect(page.getByRole("navigation", { name: "Asosiy menyu" }).getByRole("button", { name: /Esse/ })).toContainText("1");
  const pay = page.getByTestId("today-payment");
  await expect(pay).toHaveAttribute("data-level", "soon");
  await expect(pay).toContainText("350 000 soʻm toʻlashingiz kerak");
  await expect(pay).toContainText("Toʻlov muddati 22-dekabrda tugaydi, 3 kun qoldi");
  await hero(page).getByRole("button", { name: "Bahoni ochish" }).click();
  await expect.poll(() => path(page)).toBe("/esse/essay-teacher");
});

test("sinov e'lon qilindi, kelmagan dars va kechikkan to'lov qizilda", async ({ page }) => {
  await asGroupStudent(page, {
    ...BASE,
    main: { kind: "NEW_RESULT", result: TEST },
    lastLesson: { date: TODAY, status: "ABSENT", grade: null, note: "sababsiz" },
    payment: { state: "DEBTOR", level: "overdue", feeUzs: 350000, coveredUntil: "2026-12-06", daysLeft: null, overdueDays: 12 },
  });
  await expect(hero(page)).toHaveAttribute("data-kind", "NEW_TEST");
  await expect(hero(page)).toContainText("52,4");
  await expect(hero(page)).toContainText("Milliy sinov: 216 kishidan 41-oʻrin");
  await expect(page.getByTestId("today-lesson")).toContainText("Bugun kelmadingiz");
  await expect(page.getByTestId("today-lesson")).toContainText("Ustoz izohi: sababsiz");
  await expect(page.getByTestId("today-payment")).toHaveAttribute("data-level", "overdue");
  const alert = page.getByRole("alert");
  await expect(alert).toContainText("350 000 soʻm toʻlashingiz kerak");
  await expect(alert).toContainText("Toʻlov muddati 6-dekabrda tugagan");
  await alert.getByRole("button", { name: "Karta raqamini koʻrish" }).click();
  await expect.poll(() => path(page)).toBe("/subscribe");
});

/** Toʻlovi kechikkan guruh oʻquvchisi: qadamlari tugagan, lekin toʻlovsiz rejim cheklangan; bugungi essesi ustozda */
const LATE: MyToday = {
  ...BASE,
  main: { kind: "ESSAY_DONE", essayId: "essay-sent", prompt: "Vatan ostonadan boshlanadi", atTeacher: true },
  essay: { sentToday: 1, aiLeft: null, aiDailyLimit: 2, trialUsed: false },
  payment: { state: "DEBTOR", level: "overdue", feeUzs: 350000, coveredUntil: "2026-12-06", daysLeft: null, overdueDays: 12 },
};
const UNPAID = { limited: true, paid: false };

/** Koʻrinib turgan blokning joyi va oʻlchami */
async function box(target: Locator) {
  const b = await target.boundingBox();
  if (!b) throw new Error("blok koʻrinmayapti");
  return b;
}

/** Daraja belgisi qatorning tik oʻrtasidan necha px chetda (eng yomoni) */
const gradeOffset = (page: Page) =>
  page.locator("li:has([data-grade])").evaluateAll((rows) =>
    Math.max(
      ...rows.map((li) => {
        const row = li.getBoundingClientRect();
        const g = li.querySelector("[data-grade]")?.getBoundingClientRect();
        return g ? Math.abs(row.top + row.height / 2 - (g.top + g.height / 2)) : 0;
      }),
    ),
  );

test("to'lovi kechikkan guruh o'quvchisi: eslatma tepada, tugagan qadamlar va guruh taklifi yo'q, esse ustozda", async ({ page }) => {
  await asGroupStudent(page, LATE, UNPAID);
  await expect(hero(page)).toHaveAttribute("data-kind", "ESSAY_DONE");
  await expect(hero(page)).toContainText("Essengiz ustozda, tekshirilgach xabar keladi");
  await expect(hero(page).getByRole("button", { name: "Natijani ochish" })).toHaveCount(0);
  const pay = await box(page.getByTestId("today-payment"));
  expect(pay.y + pay.height).toBeLessThanOrEqual((await box(hero(page))).y);
  await expect(page.getByTestId("today-steps")).toHaveCount(0);
  await expect(page.getByTestId("today-join")).toHaveCount(0);
  expect(await gradeOffset(page)).toBeLessThanOrEqual(1);
  await hero(page).getByRole("button", { name: "Esseni ochish" }).click();
  await expect.poll(() => path(page)).toBe("/esse/essay-sent");
});

test("eski server (atTeacher yo'q): bugungi esse oldingi matn bilan", async ({ page }) => {
  await asGroupStudent(page, { ...LATE, main: { kind: "ESSAY_DONE", essayId: "essay-sent", prompt: "Vatan ostonadan boshlanadi" } });
  await expect(hero(page)).toContainText("Bugun esse yubordingiz");
  await expect(hero(page).getByRole("button", { name: "Natijani ochish" })).toBeVisible();
});

test("bepul esse ishlatilgan, qadamlar tugagan: yo'q «pastdagi qadamlar»ga yo'llanmaydi", async ({ page }) => {
  await asGroupStudent(page, { ...LATE, main: { kind: "WRITE_ESSAY" }, essay: { ...LATE.essay, aiLeft: 0, trialUsed: true } }, UNPAID);
  await expect(hero(page)).toContainText("Toʻlov tasdiqlangach yana esse yubora olasiz");
  await expect(page.getByText("pastdagi qadamlar")).toHaveCount(0);
});

test("guruhdagi, qadamlari tugamagan o'quvchi: qadamlar qoladi, guruh taklifi yo'q", async ({ page }) => {
  await asGroupStudent(page, BASE, { limited: true, accepted: false });
  await expect(page.getByTestId("today-steps")).toContainText("2 / 3");
  await expect(page.getByTestId("today-join")).toHaveCount(0);
});

test("320px: qadamlar hisobi bir qatorda, hech narsa chetdan chiqmaydi", async ({ browser }) => {
  const size = { name: "320", width: 320, height: 640, deviceScaleFactor: 2 };
  const trial = await sizedPage(browser, size);
  await signUpStudent(trial, "Jasur");
  const count = await box(trial.getByText("1 / 3"));
  expect(count.height).toBeLessThan(30);
  expect(await overflowX(trial)).toBeLessThanOrEqual(0);
  await shot(trial, "r04b", "bugun-yangi-oquvchi-320");
  await trial.context().close();
  const late = await sizedPage(browser, size);
  await asGroupStudent(late, LATE, UNPAID);
  await hero(late).waitFor();
  expect(await overflowX(late)).toBeLessThanOrEqual(0);
  await shot(late, "r04b", "bugun-kechikkan-320");
  await late.context().close();
});

test("yuklab bo'lmasa: tushunarli xabar va qayta urinish", async ({ page }) => {
  let fail = true;
  await page.route("**/api/me/today", (route) => (fail ? route.fulfill({ status: 500, json: { message: "x" } }) : route.fallback()));
  await signUpStudent(page, "Xato");
  await expect(page.getByRole("alert")).toContainText("Yuklab boʻlmadi");
  fail = false;
  await page.getByRole("button", { name: "Qayta urinish" }).click();
  await expect(hero(page)).toBeVisible();
});

for (const size of APP_SIZES) {
  test(`Bugun ${size.name}px: uch holat, hech narsa chetdan chiqmaydi`, async ({ browser }) => {
    const trial = await sizedPage(browser, size);
    await signUpStudent(trial, "Jasur");
    await hero(trial).waitFor();
    expect(await overflowX(trial)).toBeLessThanOrEqual(0);
    await shot(trial, "r04b", `bugun-yangi-oquvchi-${size.name}`);
    await trial.context().close();

    for (const [name, today] of [
      ["oddiy-kun", BASE],
      [
        "yangi-natija",
        {
          ...BASE,
          main: { kind: "NEW_RESULT", result: ESSAY },
          results: [ESSAY, AI_ESSAY, TEST],
          payment: SOON,
        },
      ],
    ] as [string, MyToday][]) {
      const page = await sizedPage(browser, size);
      await asGroupStudent(page, today);
      await hero(page).waitFor();
      await page.waitForLoadState("networkidle");
      expect(await overflowX(page), name).toBeLessThanOrEqual(0);
      await shot(page, "r04b", `bugun-${name}-${size.name}`);
      await page.context().close();
    }
  });
}
