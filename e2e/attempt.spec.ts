import { expect, test, type Page } from "@playwright/test";
import { PrismaClient } from "@onatili/db";
import { overflowX, signUpStudent } from "./app";
import { ALL, ESSAY, MILLIY_DONE, MILLIY_WAIT, MIXED, PASSAGE, SINGLE, openAttempt, result, setDark, state, timed } from "./attempt-data";

// Test ishlash va natija (tasdiqlangan koʻrinish: 7- va 8-sahifa). Birinchi test haqiqiy API bilan, qolganlari namuna javob bilan.

const prisma = new PrismaClient();
// Har ishchida oʻz maʼlumoti: parallel yurganda biri ikkinchisinikini oʻchirmaydi
const P = `e2e-attempt-${process.env.TEST_PARALLEL_INDEX ?? 0}`;
const btn = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const summary = (page: Page) => page.getByTestId("result-summary");
const review = (page: Page, n: number) => page.getByTestId("review").nth(n);
const count = (page: Page, text: string) => expect(page.getByTestId("attempt").getByText(text, { exact: true })).toBeVisible();

async function cleanup() {
  await prisma.course.deleteMany({ where: { id: P } });
  await prisma.test.deleteMany({ where: { id: { startsWith: P } } });
  await prisma.question.deleteMany({ where: { id: { startsWith: P } } });
}
/** Uch savollik bepul mavzu testi: bitta javob, yozma, bir nechta javob */
async function seed() {
  await cleanup();
  const option = (id: string, text: string, isCorrect = false) => ({ id: `${P}-${id}`, text, isCorrect });
  const questions = [
    { id: `${P}-q1`, type: "SINGLE" as const, text: "Unli tovushni toping", options: { create: [option("a", "b"), option("b", "o", true)] } },
    { id: `${P}-q2`, type: "TEXT" as const, text: "Nechta boʻgʻin bor?", correctText: "2" },
    {
      id: `${P}-q3`,
      type: "MULTIPLE" as const,
      text: "Undoshlarni belgilang",
      options: { create: [option("c", "d", true), option("d", "e"), option("e", "f", true)] },
    },
  ];
  await prisma.course.create({
    data: {
      id: P,
      title: "E2E test ishlash",
      isPublished: true,
      topics: {
        create: {
          title: "E2E mavzu",
          tests: {
            create: {
              id: `${P}-t`,
              type: "TOPIC",
              title: "E2E ishlash testi",
              shuffle: false,
              isFree: true,
              isPublished: true,
              questions: { create: questions.map((q, order) => ({ order, question: { create: q } })) },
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

test("haqiqiy API: javob saqlanadi, sahifa yangilansa davom etadi, natija chiqadi", async ({ page }) => {
  await seed();
  const { id: telegramId } = await signUpStudent(page, "Haqiqiy");
  const { id } = await prisma.attempt.create({ data: { user: { connect: { telegramId } }, test: { connect: { id: `${P}-t` } } } });
  await page.goto(`http://127.0.0.1:5180/attempt/${id}`);

  await count(page, "1 / 3");
  await expect(btn(page, "Oldingi")).toBeDisabled();
  const saved = page.waitForResponse((r) => r.url().includes("/answers/") && r.ok());
  await page.getByRole("radio", { name: /o$/ }).click();
  await saved;

  // Yangilansa: javobsiz birinchi savoldan davom etadi, oldingi javob joyida
  await page.reload();
  await count(page, "2 / 3");
  await btn(page, "Oldingi").click();
  await expect(page.getByRole("radio", { name: /o$/ })).toBeChecked();
  await btn(page, "Keyingi savol").click();
  // Yozilgan javob kutib turmasdan yakunlansa ham yoʻqolmaydi
  await page.getByLabel("Javobingiz").fill("2");
  await btn(page, "Keyingi savol").click();
  await page.getByRole("checkbox", { name: /d$/ }).click();
  page.once("dialog", (d) => d.accept());
  await btn(page, "Yakunlash").click();
  await expect(summary(page)).toContainText("3 tadan 2 tasi toʻgʻri");
  await expect(summary(page)).toContainText("67%");
  await expect(review(page, 1)).toContainText("Sizning javobingiz: 2");
  await expect(review(page, 2)).toContainText("Xato");
});

test("hamma savol turi: tanlash, yozish, matn bilan, rasmli; soʻrovlar avvalgidek", async ({ page }) => {
  const log = await openAttempt(page, state());
  await count(page, "1 / 6");
  await expect(page.getByTestId("attempt")).toContainText("Fonetika: 1-test, 1 ball");
  await page.getByRole("radio", { name: "A 7 ta" }).click();
  await page.getByRole("radio", { name: "C 6 ta" }).click();
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(1);

  await btn(page, "Keyingi savol").click();
  await page.getByLabel("Javobingiz").fill("2");
  await expect.poll(() => log.saved.at(-1)).toEqual({ questionId: "q2", optionIds: [], textAnswer: "2" });

  await btn(page, "Keyingi savol").click();
  await expect(page.getByText("Bir nechta javob tanlang")).toBeVisible();
  await page.getByRole("checkbox", { name: "A a" }).click();
  await page.getByRole("checkbox", { name: "C oʻ" }).click();
  await expect.poll(() => log.saved.at(-1)?.optionIds).toEqual(["q3-a", "q3-c"]);
  await page.getByRole("checkbox", { name: "A a" }).click();
  await expect.poll(() => log.saved.at(-1)?.optionIds).toEqual(["q3-c"]);

  // Umumiy matn ochiq keladi, uzun boʻlsa ham tugmalar koʻrinib turadi
  await btn(page, "Keyingi savol").click();
  await expect(page.getByTestId("passage")).toContainText("Kecha kelgumdur");
  await expect(btn(page, "Keyingi savol")).toBeInViewport({ ratio: 1 });
  await page.getByRole("button", { name: /Yigʻish/ }).click();
  await expect(page.getByTestId("passage")).not.toContainText("Kecha kelgumdur");

  await btn(page, "Keyingi savol").click();
  await expect(page.getByAltText("Savol rasmi")).toBeVisible();
  await btn(page, "Keyingi savol").click();
  await page.getByLabel("Esse matni").fill("Texnologiya hayotimizni oʻzgartirdi");
  await expect(page.getByText("3 ta soʻz")).toBeVisible();

  // Savollar roʻyxati: 5-savol javobsiz; bosilsa oʻsha savolga oʻtadi
  await btn(page, "Savollar roʻyxati").click();
  const map = page.getByRole("dialog", { name: "Javob berilgan: 4 / 6" });
  await map.getByRole("button", { name: "5-savol, javobsiz" }).click();
  await expect(map).toHaveCount(0);
  await count(page, "5 / 6");

  // Javobsiz savol borligi aytiladi; rad etilsa topshirilmaydi
  await btn(page, "Savollar roʻyxati").click();
  page.once("dialog", (d) => {
    expect(d.message()).toBe("2 ta savolga javob berilmagan. Testni yakunlaysizmi?");
    return d.dismiss();
  });
  await btn(page, "Testni yakunlash").click();
  await count(page, "5 / 6");
  expect(log.submits).toBe(0);
  // Kutib turgan esse matni ham yuboriladi
  await expect.poll(() => log.saved.some((s) => s.questionId === "q6")).toBe(true);
});

test("vaqt: qolgan vaqt koʻrinadi, tugasa oʻzi topshiriladi", async ({ page }) => {
  const log = await openAttempt(page, timed(5), result({ status: "EXPIRED" }));
  await expect(page.getByRole("timer")).toContainText(/00:0\d qoldi/);
  await page.getByRole("radio", { name: "C 6 ta" }).click();
  await expect(summary(page)).toContainText("Vaqt tugadi", { timeout: 10_000 });
  expect(log.submits).toBe(1);
  expect(log.saved.map((s) => s.optionIds)).toEqual([["q1-c"]]);
});

test("javob saqlanmasa aytiladi", async ({ page }) => {
  await openAttempt(page, state());
  await page.route("**/api/attempts/a1/answers/*", (r) => r.fulfill({ status: 500, json: { message: "x" } }));
  await page.getByRole("radio", { name: "C 6 ta" }).click();
  await expect(page.getByRole("alert")).toContainText("Javob saqlanmadi. Internetni tekshiring.");
});

test("internet uzilganda belgilangan javob yoʻqolmaydi: yetib bormaguncha yakunlanmaydi, qaytgach yuboriladi", async ({ page }) => {
  const log = await openAttempt(page, state({ questions: [SINGLE] }));
  page.on("dialog", (d) => void d.accept());
  let online = false;
  await page.route("**/api/attempts/a1/answers/*", (r) => (online ? r.fallback() : r.abort()));
  await page.getByRole("radio", { name: "C 6 ta" }).click();
  await btn(page, "Yakunlash").click();
  await expect(page.getByRole("alert")).toContainText("Baʼzi javoblar hali saqlanmadi");
  expect(log.submits).toBe(0);
  online = true;
  await btn(page, "Yakunlash").click();
  await expect(summary(page)).toBeVisible();
  expect(log.saved.map((s) => s.optionIds)).toEqual([["q1-c"]]);
  expect(log.submits).toBe(1);
});

test("natija: bitta xulosa, soʻz bilan holat, javobsiz savol, xatolar filtri", async ({ page }) => {
  await openAttempt(page, result());
  await expect(summary(page)).toContainText("25%");
  await expect(summary(page)).toContainText("4 tadan 1 tasi toʻgʻri");
  await expect(summary(page)).toContainText("Mavzuni takrorlang");
  await expect(summary(page)).toContainText("Fonetika: 1-test, 5 daqiqa");
  // Hamma savol bir xil ballik: ball takrorlanmaydi
  await expect(page.getByTestId("attempt-result")).not.toContainText(/ball/i);
  await expect(review(page, 0)).toContainText("Toʻgʻri");
  await expect(review(page, 0)).toContainText("sizning javobingiz");
  await expect(review(page, 1)).toContainText("Javob bermagansiz. Toʻgʻri javob: 2");
  await expect(review(page, 2)).toContainText("Javob bermagansiz.");
  await page.getByRole("radio", { name: "Faqat xatolar" }).click();
  await expect(page.getByTestId("review")).toHaveCount(3);
  await expect(btn(page, "Orqaga").last()).toBeVisible();
  await expect(btn(page, "Qayta topshirish")).toBeVisible();
});

test("natija: har xil ballik testda ball alohida, milliy sinovda 75 ballik shkala", async ({ browser }) => {
  const open = async (data: Parameters<typeof openAttempt>[1]) => {
    const page = await (await browser.newContext()).newPage();
    await openAttempt(page, data);
    return page;
  };
  const mixed = await open(MIXED);
  await expect(summary(mixed)).toContainText("2 tadan 1 tasi toʻgʻri");
  await expect(summary(mixed)).toContainText("Ball: 21,5 / 27,5");
  await expect(review(mixed, 0)).toContainText("1-savol, 2,5 / 2,5 ball");
  await expect(review(mixed, 1)).toContainText("Sizning javobingiz: 3. Toʻgʻri javob: 2");
  await expect(review(mixed, 2)).toContainText("Dalillar yaxshi tanlangan");
  await expect(btn(mixed, "Qayta topshirish")).toHaveCount(0);
  await mixed.context().close();

  const done = await open(MILLIY_DONE);
  await expect(summary(done)).toContainText("61,2");
  await expect(done.getByTestId("milliy")).toContainText("Qobiliyat (Rasch)");
  await expect(review(done, 0)).not.toContainText("ball");
  await done.context().close();

  const wait = await open(MILLIY_WAIT);
  await expect(summary(wait)).toContainText("Daraja yozma ish tekshirilgach chiqadi");
  await expect(review(wait, 2)).toContainText("Tekshirilmoqda");
  await wait.context().close();
});

for (const dark of [false, true]) {
  test(`tor va oddiy ekran, ${dark ? "tungi" : "yorugʻ"}: yonga surilmaydi, tugmalar pastda`, async ({ page }) => {
    await openAttempt(page, timed(3600, { testTitle: "Leksikologiya va frazeologiya: takrorlash uchun katta test" }));
    await setDark(page, dark);
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 640 });
      for (let i = 0; i < ALL.length; i++) {
        await count(page, `${i + 1} / ${ALL.length}`);
        expect(await overflowX(page)).toBe(0);
        await expect(btn(page, i < ALL.length - 1 ? "Keyingi savol" : "Yakunlash")).toBeInViewport({ ratio: 1 });
        if (i < ALL.length - 1) await btn(page, "Keyingi savol").click();
      }
      for (let i = 1; i < ALL.length; i++) await btn(page, "Oldingi").click();
    }
  });
}

test("klaviatura ochiq: yozish joyi pastdagi tugmalar ostida qolmaydi", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await openAttempt(page, state({ questions: [{ ...PASSAGE, type: "TEXT", options: [] }, ESSAY] }));
  const visible = async (label: string) => {
    const field = page.getByLabel(label);
    await field.focus();
    // Klaviatura: Android'da oynaning boʻyi qisqaradi va brauzer yozilayotgan joyni koʻrinadigan qilib suradi
    await page.setViewportSize({ width: 360, height: 340 });
    await field.evaluate((el) => el.scrollIntoView({ block: "nearest" }));
    const [box, foot] = await Promise.all([field.boundingBox(), btn(page, "Oldingi").boundingBox()]);
    expect(Math.min((box?.y ?? 0) + (box?.height ?? 0), 340)).toBeLessThanOrEqual(foot?.y ?? 0);
    expect(await overflowX(page)).toBe(0);
    await page.setViewportSize({ width: 360, height: 640 });
  };
  await visible("Javobingiz");
  await btn(page, "Keyingi savol").click();
  await visible("Esse matni");
});

test("50 savollik sinov: roʻyxat va tugmalar 320 da ham sigʻadi", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const questions = Array.from({ length: 50 }, (_, i) => ({ ...PASSAGE, id: `m${i}` }));
  await openAttempt(page, timed(10_800, { testTitle: "Milliy sinov", gradingScale: "MILLIY_SERTIFIKAT", questions }));
  await expect(page.getByTestId("attempt")).not.toContainText("1 ball");
  expect(await overflowX(page)).toBe(0);
  await btn(page, "Savollar roʻyxati").click();
  await expect(btn(page, "Testni yakunlash")).toBeInViewport({ ratio: 1 });
  await btn(page, "50-savol, javobsiz").click();
  await count(page, "50 / 50");
});
