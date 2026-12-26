import { expect, test, type Page } from "@playwright/test";
import { PrismaClient } from "@onatili/db";
import { APP_SIZES, overflowX, shot, signUpStudent, sizedPage } from "./app";
import { COURSE, MOCK, course, lesson, mockTest, openPractice, topicTest } from "./practice-data";
import { openAsTelegram } from "./telegram";

// "Mashq" tabi (oldingi "Darslar"): Darslar va Testlar boʻlimlari, yopiq dars va testning sababi, eski manzillar.

const prisma = new PrismaClient();
const P = "e2e-mashq";
const path = (page: Page) => new URL(page.url()).pathname;
const hero = (page: Page) => page.getByTestId("practice-hero");
const sections = (page: Page) => page.getByRole("radiogroup", { name: "Mashq boʻlimi" });
const section = (page: Page, name: string) => sections(page).getByRole("radio", { name });
const row = (page: Page, name: string | RegExp) => page.getByRole("listitem").filter({ hasText: name });

async function cleanup() {
  await prisma.course.deleteMany({ where: { id: P } });
  await prisma.test.deleteMany({ where: { id: { startsWith: P } } });
  await prisma.question.deleteMany({ where: { id: { startsWith: P } } });
}
/** Bepul, pullik va yashirin dars, bitta bepul mavzu testi */
async function seed() {
  await cleanup();
  const question = {
    id: `${P}-q`,
    text: "Unli tovushni toping",
    options: {
      create: [
        { id: `${P}-a`, text: "a", isCorrect: true },
        { id: `${P}-b`, text: "b" },
      ],
    },
  };
  await prisma.course.create({
    data: {
      id: P,
      title: "E2E mashq",
      isPublished: true,
      topics: {
        create: {
          title: "E2E fonetika",
          lessons: {
            create: [
              { id: `${P}-free`, title: "E2E bepul dars", content: "Matn", isFree: true, isPublished: true, order: 1 },
              { id: `${P}-paid`, title: "E2E pullik dars", content: "Matn", isPublished: true, order: 2 },
              { id: `${P}-draft`, title: "E2E yashirin dars", content: "Matn", isFree: true, order: 3 },
            ],
          },
          tests: {
            create: {
              id: `${P}-t`,
              type: "TOPIC",
              title: "E2E test",
              isFree: true,
              isPublished: true,
              questions: { create: { question: { create: question } } },
            },
          },
        },
      },
    },
  });
}
test.afterAll(async () => {
  await cleanup();
  await prisma.$disconnect();
});

test("haqiqiy API: bepul dars ochiladi, keyin davom etadi; testni darssiz ishlaydi; pullik dars sababi bilan yopiq", async ({ page }) => {
  await seed();
  await signUpStudent(page, "Haqiqiy");
  await page.getByRole("navigation", { name: "Asosiy menyu" }).getByRole("button", { name: "Mashq" }).click();
  await expect.poll(() => path(page)).toBe("/mashq");
  await expect(row(page, "E2E bepul dars")).toContainText("Bepul dars");
  await expect(page.getByText("E2E yashirin dars")).toHaveCount(0);

  // Pullik dars: roʻyxatda ham, oynada ham sababi va nima qilish yozilgan
  await expect(row(page, "E2E pullik dars")).toContainText("Yopiq, obuna kerak");
  await row(page, "E2E pullik dars").getByRole("button").click();
  await expect(page.getByRole("dialog", { name: "Bu dars hozir yopiq" })).toContainText("Obunasi bor yoki guruhda oʻqiydigan");
  await page.keyboard.press("Escape");

  await row(page, "E2E bepul dars").getByRole("button").click();
  await expect(page.getByRole("heading", { name: "E2E bepul dars" })).toBeVisible();
  // Sinov rejimida shu dars qayta ochilaveradi va tepada "Davom ettirish" boʻlib turadi
  await page.goto("http://127.0.0.1:5180/lessons");
  await expect(hero(page)).toContainText("Davom ettirish");
  await expect(hero(page)).toContainText("E2E bepul dars");

  // Test: Testlar boʻlimidan, darsni tugatmasdan
  await section(page, "Testlar").click();
  await row(page, "E2E fonetika").getByRole("button").click();
  await expect(page.getByText("Unli tovushni toping")).toBeVisible();
  await expect.poll(() => path(page)).toMatch(/^\/attempt\//);
  await page.goBack();
  await expect(row(page, "E2E fonetika")).toContainText("1 savol, davom ettirish");
});

test("Darslar: birinchi dars tepada, mavzu testi oʻz darslari ostida, darssiz mavzu bu yerda yoʻq", async ({ page }) => {
  await openPractice(page);
  await expect(section(page, "Darslar")).toBeChecked();
  await expect(sections(page).getByRole("radio")).toHaveText(["Darslar", "Testlar", "Oʻyinlar"]);
  await expect(hero(page)).toContainText("Birinchi dars");
  await expect(hero(page)).toContainText("Unli tovushlar");
  const topics = page.getByTestId("practice-topic");
  await expect(topics).toHaveCount(2);
  await expect(topics.nth(0).getByRole("listitem")).toHaveText([/Unli tovushlar.*Bepul dars/, /Harf birikmalari/, /Mavzu testi.*4 savol/]);
  await hero(page).getByRole("button", { name: "Darsni ochish" }).click();
  await expect.poll(() => path(page)).toBe("/lesson/d1");
  await expect(page.getByRole("heading", { name: "Unli tovushlar", level: 1 })).toBeVisible();
  await expect(page.getByTestId("lesson-tests")).toContainText("Mavzu testi");
  await expect(page.getByRole("button", { name: "Darsni koʻrib boʻldim" })).toBeVisible();
});

test("Testlar: milliy sinov tepada, mavzu va matn ustidagi testlar alohida, boshlashdan oldin shartlari", async ({ page }) => {
  await openPractice(page, { mocks: [MOCK, mockTest("m2", "Ikkinchi sinov", { bestPercent: 62 })] });
  await section(page, "Testlar").click();
  await expect.poll(() => path(page)).toBe("/mashq/testlar");
  await expect(hero(page)).toContainText("Namunaviy sinov, 50 savol");
  await expect(page.getByTestId("practice-mocks").getByRole("listitem")).toHaveText([/Ikkinchi sinov.*62%/]);
  await expect(page.getByTestId("practice-topics").getByRole("listitem")).toHaveText([/Fonetika.*4 savol/, /Leksikologiya.*2 savol.*80%/]);
  await expect(page.getByTestId("practice-passages").getByRole("listitem")).toHaveText([/Gʻazal tahlili.*Matn va 6 savol/, /Oʻqish matni.*Matn va 5 savol/]);
  let started = 0;
  await page.route("**/api/tests/m1/attempts", (r) => {
    started++;
    return r.fulfill({ status: 403, json: { code: "SUBSCRIPTION_REQUIRED", message: "x" } });
  });
  await hero(page).getByRole("button", { name: "Sinovni boshlash" }).click();
  const dialog = page.getByRole("dialog", { name: "Namunaviy sinov" });
  await expect(dialog).toContainText("50 savol, 3 soat. Boshlaganingizdan keyin vaqt toʻxtamaydi");
  expect(started).toBe(0);
  // Roʻyxat eskirgan, server rad etdi: jim qolmaydi, sababi shu yerda chiqadi
  await dialog.getByRole("button", { name: "Sinovni boshlash" }).click();
  await expect(page.getByRole("dialog", { name: "Bu sinov hozir yopiq" })).toBeVisible();
  await page.getByRole("button", { name: "Obuna boʻlish" }).click();
  await expect.poll(() => path(page)).toBe("/subscribe");
});

test("faqat test boʻlsa Testlar ochiladi, faqat dars boʻlsa Darslar; boʻsh boʻlim koʻrsatilmaydi", async ({ browser }) => {
  const open = async (data: Parameters<typeof openPractice>[1], url: string) => {
    const page = await (await browser.newContext()).newPage();
    await openPractice(page, data, url);
    return page;
  };
  const onlyTests = await open({ courses: [course(["Fonetika", [], [topicTest("t", "Test")]])], mocks: [] }, "/mashq");
  await expect.poll(() => path(onlyTests)).toBe("/mashq/testlar");
  await expect(row(onlyTests, "Fonetika")).toBeVisible();
  await expect(sections(onlyTests).getByRole("radio")).toHaveText(["Testlar", "Oʻyinlar"]);
  await onlyTests.context().close();

  const onlyLessons = await open({ courses: [course(["Fonetika", [lesson("a", "Yagona dars")], []])], mocks: [] }, "/mocks");
  await expect.poll(() => path(onlyLessons)).toBe("/mashq");
  await expect(hero(onlyLessons)).toContainText("Yagona dars");
  await expect(sections(onlyLessons).getByRole("radio")).toHaveText(["Darslar", "Oʻyinlar"]);
  await onlyLessons.context().close();

  // Hech narsa yoʻq: tab yashirin
  const empty = await open({ courses: [], mocks: [] }, "/");
  await expect(empty.getByRole("navigation", { name: "Asosiy menyu" }).getByRole("button")).toHaveText(["Bugun", "Esse", "Natijalar", "Profil"]);
  await empty.context().close();
});

test("Oʻyinlar: «Tez orada», roʻyxat qulflangan va bosilmaydi", async ({ page }) => {
  await openPractice(page);
  await section(page, "Oʻyinlar").click();
  await expect.poll(() => path(page)).toBe("/mashq/oyinlar");
  await expect(page.getByTestId("games-soon")).toHaveText("Tez oradaBu yerda ona tili oʻyinlari boʻladi.");
  const games = page.getByTestId("games-list");
  await expect(games.getByRole("listitem")).toHaveText(["Bugungi 5 savol", "Toʻgʻri yozilganini top", "Maʼnodoshini top", "Gʻazaldagi soʻz"]);
  await expect(games.getByRole("img", { name: "Hali yopiq" })).toHaveCount(4);
  await expect(games.getByRole("button")).toHaveCount(0);
  await games.getByText("Bugungi 5 savol").click();
  expect(path(page)).toBe("/mashq/oyinlar");
});

test("eski manzillar: /lessons, /darslar, /tests, /mocks", async ({ page }) => {
  const user = await openPractice(page, {}, "/");
  for (const [from, to] of [
    ["/lessons", "/mashq"],
    ["/darslar", "/mashq"],
    ["/tests", "/mashq/testlar"],
    ["/mocks", "/mashq/testlar"],
    ["/mashq/yoq-bolim", "/mashq"],
  ] as const) {
    await openAsTelegram(page, user, from);
    await expect.poll(() => path(page), { message: from }).toBe(to);
    await expect(hero(page)).toBeVisible();
  }
});

test("yopiq: ustoz yopgan, sinov imkoniyati ishlatilgan; dars sahifasida ham sababi va yoʻli yozilgan", async ({ page }) => {
  const locked = course(["Fonetika", [lesson("d9", "Yopiq dars", { locked: true })], [topicTest("t9", "Yopiq test", { locked: true })]]);
  await openPractice(page, { courses: [locked], mocks: [mockTest("m9", "Yopiq sinov", { locked: true })], me: { accessMode: "CLOSED" } });
  await expect(hero(page)).toContainText("Keyingi dars yopiq");
  await hero(page).getByRole("button", { name: "Qanday ochiladi" }).click();
  await expect(page.getByRole("dialog")).toContainText("Ustoz kirishingizni vaqtincha yopgan");
  await page.getByRole("button", { name: "Ustozga yozish" }).click();
  await expect.poll(() => path(page)).toBe("/chat");
});

test("sinov rejimi: toʻgʻridan-toʻgʻri ochilgan ikkinchi dars nega ochilmasligini aytadi", async ({ page }) => {
  await page.route("**/api/lessons/d2", (r) => r.fulfill({ status: 403, json: { code: "TRIAL_LIMIT", message: "x" } }));
  const me = { parentStatus: "NONE" as const, trial: { limited: true, accepted: false, paid: false, used: ["LESSON" as const] } };
  await openPractice(page, { me }, "/lesson/d2");
  await expect(page.getByRole("heading", { name: "Bu dars hozir yopiq" })).toBeVisible();
  await expect(page.getByTestId("lock-text")).toContainText("ota-onangizni ulash, sizni ustoz tasdiqlashi, toʻlov");
  await page.getByRole("button", { name: "Ota-onani ulash" }).click();
  await expect.poll(() => path(page)).toBe("/parents");
});

test("yuklab boʻlmasa: tushunarli xabar va qayta urinish", async ({ page }) => {
  await openPractice(page, {}, "/");
  let fail = true;
  await page.route("**/api/mocks", (r) => (fail ? r.fulfill({ status: 500, json: { message: "x" } }) : r.fallback()));
  await page.getByRole("navigation", { name: "Asosiy menyu" }).getByRole("button", { name: "Mashq" }).click();
  await expect(page.getByRole("alert")).toContainText("Yuklab boʻlmadi");
  fail = false;
  await page.getByRole("button", { name: "Qayta urinish" }).click();
  await expect(hero(page)).toBeVisible();
});

for (const size of [{ name: "320", width: 320, height: 640, deviceScaleFactor: 2 }, ...APP_SIZES] as const) {
  test(`Mashq ${size.name}px: yorugʻ va tungi, hech narsa chetdan chiqmaydi`, async ({ browser }) => {
    const page = await sizedPage(browser, size as (typeof APP_SIZES)[number]);
    const long = "Undosh tovushlarning paydo boʻlish oʻrni va usuliga koʻra tasnifi";
    const uzun = lesson("uzun", long, { locked: true, durationSec: 1500 });
    const topics = COURSE.topics.map((t, i) => (i === 0 ? { ...t, lessons: [...t.lessons, uzun] } : t));
    await openPractice(page, { courses: [{ ...COURSE, topics }], mocks: [MOCK, mockTest("m2", `${long}, 2-variant`, { bestPercent: 100 })] });
    for (const [name, url] of [
      ["darslar", "/mashq"],
      ["testlar", "/mashq/testlar"],
      ["oyinlar", "/mashq/oyinlar"],
      ["dars", "/lesson/d1"],
    ] as const) {
      await page.evaluate((to) => {
        history.pushState(null, "", to);
        dispatchEvent(new PopStateEvent("popstate"));
      }, url);
      await page.getByTestId({ dars: "lesson", oyinlar: "games-soon" }[name as string] ?? "practice-hero").waitFor();
      await page.waitForLoadState("networkidle");
      for (const scheme of ["light", "dark"]) {
        await page.evaluate((s) => (document.documentElement.dataset.scheme = s), scheme);
        expect(await overflowX(page), `${name} ${scheme}`).toBeLessThanOrEqual(0);
        await shot(page, "mashq", `${name}-${size.name}-${scheme}`);
      }
    }
    await page.context().close();
  });
}
