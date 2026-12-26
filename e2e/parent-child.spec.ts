import { expect, test, type Page } from "@playwright/test";
import type { ChildDetail } from "@onatili/shared";
import { APP_SIZES, boxOf, overflowX, shot, sizedPage } from "./app";
import { ABSENT, aiEssay, DILNOZA, linkChild, newParent, openAsParent, prisma } from "./parent";
import { openAsTelegram } from "./telegram";

// R-07a: ota-ona «Farzandim» (maket ilova-14). Bitta test haqiqiy API bilan (bazadagi farzand va davomat);
// maketdagi holatlar uchun GET /me/children/:id javobi testda beriladi.

test.afterAll(() => prisma.$disconnect());

const path = (page: Page) => new URL(page.url()).pathname;
const hero = (page: Page) => page.getByTestId("child-lesson");
const nav = (page: Page) => page.getByRole("navigation", { name: "Asosiy menyu" });

test("haqiqiy API: bugungi dars, bo'sh holatlar, davomat sahifasi", async ({ page }) => {
  const parent = await newParent();
  const child = await linkChild(parent, { firstName: "Dilnoza", lastName: "Allayarova", group: "Du-Chor-Ju", grades: [5, 4, null, 5] });
  await openAsTelegram(page, parent);
  await expect(page.getByRole("heading", { name: "Dilnoza", exact: true })).toBeVisible();
  await expect(page.getByText(`${child.groupName} guruhi`)).toBeVisible();
  await expect(nav(page).getByRole("button")).toHaveText(["Farzandim", "Ustozga yozish", "Profil"]);
  await expect(hero(page)).toHaveAttribute("data-tone", "good");
  await expect(hero(page)).toContainText(/^Bugun, /);
  await expect(hero(page)).toContainText("Darsga keldi, baho 5");
  const strip = hero(page).getByRole("img", { name: "Oxirgi 4 darsdan 3 tasiga kelgan" });
  await expect(strip.locator("[data-status=absent]")).toHaveCount(1);
  await expect(page.getByTestId("child-essay")).toContainText("Hali esse yoʻq.");
  await expect(page.getByTestId("child-tests")).toContainText("Hali sinov natijasi yoʻq.");
  await expect(page.getByTestId("child-payment")).toHaveAttribute("data-level", "none");

  await hero(page).getByRole("button", { name: "Davomatni ochish" }).click();
  await expect.poll(() => path(page)).toBe("/davomat");
  const days = page.getByTestId("child-attendance").getByRole("listitem");
  await expect(days).toHaveCount(4);
  await expect(days.nth(0)).toContainText("Baho 5");
  await expect(days.nth(2)).toContainText("Kelmadi");
  // Ichki sahifada pastki menyu yo'q
  await expect(nav(page)).toHaveCount(0);
});

test("dars kuni, hammasi joyida: bitta gap, ustoz bahosi siyohda, sinovlar, to'lov", async ({ page }) => {
  await openAsParent(page, [DILNOZA]);
  await expect(page.getByText("Du-Chor-Ju 14:00 guruhi")).toBeVisible();
  await expect(hero(page)).toContainText("Bugun, juma");
  await expect(hero(page)).toContainText("Darsga keldi, baho 5");
  await expect(hero(page)).toContainText("Dekabrda 8 ta darsdan 7 tasiga kelgan");
  await expect(hero(page).getByRole("img", { name: "Oxirgi 8 darsdan 7 tasiga kelgan" }).locator("i")).toHaveCount(8);

  const essay = page.getByTestId("child-essay");
  await expect(essay).toContainText("Texnologiya inson muloqotini boyitadimi?");
  await expect(essay.getByRole("img", { name: "Ustoz bahosi: 21 / 24" })).toHaveAttribute("data-variant", "ink");
  await expect(essay.getByRole("img", { name: /12 band boʻyicha ball, jami 21 \/ 24/ }).locator("i")).toHaveCount(12);
  await expect(essay.locator("figure[data-variant=ink]")).toContainText("Xulosa qismi kuchli chiqibdi.");
  await expect(essay.locator("figcaption")).toHaveText("Ustoz, bugun");
  // AI taxmini bosh sahifada ball bo'lib ko'rinmaydi
  await expect(essay.locator("[data-variant=ai]")).toHaveCount(0);

  const tests = page.getByTestId("child-tests").getByRole("listitem");
  await expect(tests).toHaveCount(2);
  await expect(tests.nth(0)).toContainText("Milliy sinov, 13-dekabr");
  await expect(tests.nth(0)).toContainText("216 kishidan 12-oʻrin");
  await expect(tests.nth(0)).toContainText("61,2");
  await expect(tests.nth(0).locator("[data-grade]")).toHaveText("A");
  const pay = page.getByTestId("child-payment");
  await expect(pay).toContainText("Toʻlov 4-yanvargacha toʻlangan");
  await expect(pay).toContainText("Oyiga 350 000 soʻm");
  await expect(page.getByRole("alert")).toHaveCount(0);

  await tests.nth(0).getByRole("button").click();
  await expect.poll(() => path(page)).toBe("/sinov/test-1");
});

test("e'tibor kerak: kelmagan kuni qizil blok va «Ustozga yozish», kechikkan to'lov tepada", async ({ page }) => {
  await openAsParent(page, [ABSENT]);
  await expect(hero(page)).toHaveAttribute("data-tone", "bad");
  await expect(hero(page)).toContainText("Darsga kelmadi");
  await expect(hero(page)).toContainText("Bu oyda ikkinchi marta. Sababini ustozga yozing.");
  await expect(hero(page)).toHaveCSS("background-color", "rgb(124, 29, 23)");
  await expect(hero(page).getByRole("img")).toHaveCount(0);
  const pay = page.getByTestId("child-payment");
  await expect(pay).toHaveCount(1);
  await expect(pay).toHaveAttribute("data-level", "overdue");
  await expect(pay).toHaveRole("alert");
  await expect(pay).toContainText("350 000 soʻm toʻlashingiz kerak");
  await expect(pay).toContainText("Toʻlov muddati 5-dekabrda tugagan");
  // Eng tepada: dars blokidan ham yuqorida
  expect((await boxOf(pay)).y).toBeLessThan((await boxOf(hero(page))).y);
  await pay.getByRole("button", { name: "Karta raqamini koʻrish" }).click();
  await expect.poll(() => path(page)).toBe("/tolov");
  await page.goBack();
  await hero(page).getByRole("button", { name: "Ustozga yozish" }).click();
  await expect.poll(() => path(page)).toBe("/chat");
});

test("ustoz baholamagan: AI taxmini faqat matnda; online o'quvchida dars bloki yo'q", async ({ page }) => {
  const sardor: ChildDetail = {
    ...DILNOZA,
    id: "child-sardor",
    name: "Sardor Allayarov",
    groupName: null,
    online: true,
    schedule: null,
    lesson: { when: "none", date: null, tone: "neutral", text: "Hali dars belgilanmagan", note: null, monthText: null },
    attendance: { month: { came: 0, total: 0, late: 0, absent: 0, avgGrade: null }, records: [] },
    essays: [aiEssay("ai-2", 14.5, "2026-12-16"), aiEssay("ai-1", 13, "2026-12-10")],
    tests: [],
    pendingTests: [{ id: "p1", title: "Milliy sinov", takenAt: "2026-12-17T04:00:00.000Z" }],
    payments: { offline: null, subscription: { planName: "Oylik", endsAt: "2027-01-09T10:00:00.000Z" } },
  };
  await openAsParent(page, [sardor]);
  await expect(page.getByText("Online oʻquvchi")).toBeVisible();
  await expect(hero(page)).toHaveCount(0);
  const essay = page.getByTestId("child-essay");
  await expect(essay).toContainText("Hali ustoz baholagan esse yoʻq. Sardor AI ga 2 ta esse yuborgan: taxminiy ball 13 va 14,5.");
  await expect(essay.getByRole("img")).toHaveCount(0);
  await expect(page.getByTestId("child-tests")).toContainText("Natija ustoz tekshirgach chiqadi");
  await expect(page.getByTestId("child-payment")).toContainText("Online obuna 9-yanvargacha");
});

test("ichki sahifalar: yozma ishlar (AI qalamda, matnda), sinovlar, to'lov va karta", async ({ page }) => {
  await page.route("**/api/billing", (route) =>
    route.fulfill({
      json: {
        plans: [],
        card: { number: "8600123412341234", holder: "Ustoz Ustozov", note: null },
        subscription: null,
        pending: null,
        history: [],
        offline: null,
      },
    }),
  );
  await openAsParent(page, [DILNOZA]);
  await page.getByTestId("child-essay").getByRole("link", { name: "Hammasi" }).click();
  await expect.poll(() => path(page)).toBe("/esse");
  await expect(page.getByRole("heading", { name: "Yozma ishlar" })).toBeVisible();
  const items = page.getByTestId("child-essay-item");
  await expect(items).toHaveCount(2);
  await expect(items.nth(0)).toHaveAttribute("data-source", "teacher");
  await expect(items.nth(0)).toContainText("Esse, bugun");
  await items.nth(0).getByText("Bandlar boʻyicha izohlar").click();
  await expect(items.nth(0)).toContainText("Punktuatsiya: 1 / 2");
  await expect(items.nth(0)).toContainText("Vergullarga eʼtibor bering.");
  // AI: ball belgisi va 12 band chizilmaydi, faqat matn
  await expect(items.nth(1).getByRole("img")).toHaveCount(0);
  await expect(items.nth(1).locator("[data-variant=ai]")).toContainText("Taxminiy ball 17,5 / 24. Ustoz hali baholamagan");

  await page.goBack();
  await page.getByTestId("child-tests").getByRole("link", { name: "Hammasi" }).click();
  await expect.poll(() => path(page)).toBe("/sinov");
  await expect(page.getByTestId("child-tests-all").getByRole("listitem")).toHaveCount(3);

  await page.goBack();
  await page.getByTestId("child-payment").getByRole("button").click();
  await expect.poll(() => path(page)).toBe("/tolov");
  const pay = page.getByTestId("child-payment-page");
  await expect(pay).toContainText("Toʻlov 4-yanvargacha toʻlangan");
  await expect(pay.getByTestId("pay-card")).toContainText("8600 1234 1234 1234");
  await expect(pay.getByTestId("pay-card")).toContainText("Ustoz Ustozov");
  await expect(pay.getByTestId("pay-history")).toContainText("5-dekabr kuni toʻlangan");
  await expect(pay.getByTestId("pay-history")).toContainText("350 000 soʻm");
});

test("eski manzillar: bot tugmasi /external/:id va /profile yangi manzilga o'tadi", async ({ page }) => {
  const parent = await openAsParent(page, [DILNOZA], { path: "/external/test-1?x=1" });
  await expect.poll(() => path(page)).toBe("/sinov/test-1");
  expect(new URL(page.url()).search).toBe("?x=1");
  await openAsTelegram(page, parent, "/profile");
  await expect.poll(() => path(page)).toBe("/profil");
  await expect(nav(page).getByRole("button", { name: "Profil" })).toHaveAttribute("aria-current", "page");
});

test("yuklab bo'lmasa: tushunarli xabar va qayta urinish", async ({ page }) => {
  let fail = true;
  await openAsParent(page, [DILNOZA], { path: "/_kit" });
  await page.route("**/api/me/children/*", (route) => (fail ? route.fulfill({ status: 500, json: { message: "x" } }) : route.fallback()));
  await page.goto("http://127.0.0.1:5180/");
  await expect(page.getByRole("alert")).toContainText("Yuklab boʻlmadi");
  fail = false;
  await page.getByRole("button", { name: "Qayta urinish" }).click();
  await expect(hero(page)).toBeVisible();
});

for (const size of APP_SIZES) {
  test(`Farzandim ${size.name}px: ikki holat va ichki sahifalar, hech narsa chetdan chiqmaydi`, async ({ browser }) => {
    for (const [name, child] of [
      ["hammasi-joyida", DILNOZA],
      ["etibor-kerak", ABSENT],
    ] as const) {
      const page = await sizedPage(browser, size);
      await openAsParent(page, [child]);
      await page.getByTestId("child-today").waitFor();
      await page.waitForLoadState("networkidle");
      expect(await overflowX(page), name).toBeLessThanOrEqual(0);
      await shot(page, "r07a", `farzandim-${name}-${size.name}`);
      await page.context().close();
    }
    for (const [name, to, testId] of [
      ["yozma-ishlar", "/esse", "child-essays"],
      ["davomat", "/davomat", "child-attendance"],
      ["tolov", "/tolov", "child-payment-page"],
    ] as const) {
      const page = await sizedPage(browser, size);
      await openAsParent(page, [DILNOZA], { path: to });
      await page.getByTestId(testId).getByRole("heading", { level: 1 }).waitFor();
      await page.waitForLoadState("networkidle");
      expect(await overflowX(page), name).toBeLessThanOrEqual(0);
      await shot(page, "r07a", `${name}-${size.name}`);
      await page.context().close();
    }
  });
}
