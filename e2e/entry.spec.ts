import { expect, test, type Page } from "@playwright/test";
import { PrismaClient } from "@onatili/db";
import { internalKey } from "@onatili/shared/server";
import { APP_SIZES, overflowX, shot, signUpStudent, sizedPage } from "./app";
import { newTgId, openAsTelegram } from "./telegram";

// R-04c: kirish ekranlari (maket ilova-01). Ism bir marta ilovada so'raladi; ota-ona havolasi orqali kelgan odam
// kim taklif qilganini ko'radi va raqamini o'zi ulashadi.

const prisma = new PrismaClient();
test.afterAll(() => prisma.$disconnect());

/** Bot o'rnida: ota-ona o'quvchining havolasini ochdi (POST /internal/parent-pending) */
async function openParentInvite(page: Page, studentTgId: number, parent: { id: number; first_name: string }) {
  const sp = await prisma.studentProfile.findFirstOrThrow({ where: { user: { telegramId: BigInt(studentTgId) } }, select: { parentLinkCode: true } });
  const res = await page.request.post("http://127.0.0.1:4100/api/internal/parent-pending", {
    headers: { "x-internal-key": internalKey(process.env.BOT_TOKEN ?? "") },
    data: { from: parent, code: sp.parentLinkCode },
  });
  expect(await res.json()).toEqual({ status: "ok" });
}

test("ism: bo'sh yuborilmaydi, to'ldirilgach Bugun ochiladi", async ({ page }) => {
  await openAsTelegram(page, { id: newTgId(), first_name: "tg_nick" });
  const screen = page.getByTestId("entry-name");
  await expect(screen.getByRole("heading", { name: "Ism-familiyangiz" })).toBeVisible();
  await expect(screen).toContainText("Ustoz sizni roʻyxatda shu ism bilan koʻradi");
  // Kirish ekranida pastki menyu yo'q: avval shu savol
  await expect(page.getByRole("navigation")).toHaveCount(0);
  await page.getByRole("button", { name: "Davom etish" }).click();
  await expect(screen.getByRole("alert")).toBeVisible();
  await page.getByLabel("Ism", { exact: true }).fill("Dilnoza");
  await page.getByLabel("Familiya").fill("Allayarova");
  await page.getByLabel("Familiya").press("Enter");
  await expect(page.getByRole("heading", { name: "Salom, Dilnoza" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Asosiy menyu" })).toBeVisible();
});

test("ota-ona havolasi: kim taklif qilgani, raqam faqat tugma bosilganda so'raladi", async ({ page, browser }) => {
  const studentPage = await (await browser.newContext()).newPage();
  const student = await signUpStudent(studentPage, "Dilnoza");
  await studentPage.context().close();
  const parent = { id: newTgId(), first_name: "Ona" };
  await openParentInvite(page, student.id, parent);

  await page.addInitScript(() => {
    (window as unknown as { __contactAsked: number }).__contactAsked = 0;
  });
  await openAsTelegram(page, parent);
  // Telegram raqam oynasi: stub faqat chaqirilganini sanaydi
  await page.evaluate(() => {
    const w = window as unknown as { Telegram: { WebApp: Record<string, unknown> }; __contactAsked: number };
    w.Telegram.WebApp.requestContact = () => void w.__contactAsked++;
  });
  const screen = page.getByTestId("entry-parent");
  await expect(screen.getByRole("heading", { name: "Farzandingizni kuzatasizmi?" })).toBeVisible();
  await expect(screen).toContainText("Dilnoza Sinovchi sizni ota-onasi sifatida taklif qildi.");
  await expect(screen.getByRole("listitem")).toHaveText([/Bugun darsga keldimi/, /Esse va test natijalari/, /Toʻlov holati/]);
  await expect(screen).toContainText("Raqamingiz faqat ustozga koʻrinadi");
  const asked = () => page.evaluate(() => (window as unknown as { __contactAsked: number }).__contactAsked);
  expect(await asked()).toBe(0);
  await page.getByRole("button", { name: "Raqamimni ulashish" }).click();
  await expect.poll(asked).toBe(1);

  // "Men ota-ona emasman": ekran yopiladi, ilova ochiladi
  await page.getByRole("button", { name: "Men ota-ona emasman" }).click();
  await expect(screen).toHaveCount(0);
  await expect(page.getByRole("navigation")).toBeVisible();
});

test("Telegram'dan tashqarida: nima qilish kerakligi yozilgan", async ({ page }) => {
  await page.goto("http://127.0.0.1:5180/");
  const stop = page.getByTestId("entry-stop");
  await expect(stop).toContainText("Ilovani Telegram ichida oching");
  await expect(stop).toContainText("Bot orqali «Ilovani ochish» tugmasini bosing.");
});

for (const size of APP_SIZES) {
  test(`kirish ekranlari ${size.name}px: tugma pastda, hech narsa chetdan chiqmaydi`, async ({ browser }) => {
    const name = await sizedPage(browser, size);
    const student = { id: newTgId(), first_name: "Dilnoza" };
    await openAsTelegram(name, student);
    await name.getByLabel("Ism", { exact: true }).fill("Dilnoza");
    const button = name.getByRole("button", { name: "Davom etish" });
    const box = await button.boundingBox();
    // Asosiy tugma ekranning pastki qismida (barmoq yetadigan joyda) va kamida 44px
    expect(box?.y ?? 0).toBeGreaterThan(size.height * 0.75);
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect(await overflowX(name)).toBeLessThanOrEqual(0);
    await shot(name, "r04c", `kirish-ism-${size.name}`);
    await name.getByLabel("Familiya").fill("Allayarova");
    await button.click();
    await name.getByRole("navigation", { name: "Asosiy menyu" }).waitFor();
    await name.context().close();

    const page = await sizedPage(browser, size);
    const parent = { id: newTgId(), first_name: "Ona" };
    await openParentInvite(page, student.id, parent);
    await openAsTelegram(page, parent);
    await expect(page.getByTestId("entry-parent")).toContainText("Dilnoza Allayarova sizni ota-onasi sifatida taklif qildi.");
    expect(await overflowX(page)).toBeLessThanOrEqual(0);
    await shot(page, "r04c", `kirish-ota-ona-${size.name}`);
    await page.context().close();
  });
}
