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

/** Ustoz ro'yxatiga qo'lda kiritilgan o'quvchi (botga ulanmagan) va uning raqami */
async function rosterStudent(firstName: string) {
  const phone = `+99890${String(newTgId()).slice(-7)}`;
  const group = await prisma.group.create({ data: { name: `E2E-claim ${phone.slice(-4)}` } });
  await prisma.user.create({
    data: {
      firstName,
      lastName: "Allayarova",
      phone,
      role: "STUDENT",
      nameLocked: true,
      student: { create: { groupId: group.id, parentLinkCode: phone.slice(-8) } },
    },
  });
  return { phone, group: group.name };
}

/** Bot o'rnida: foydalanuvchi o'z raqamini ulashdi (POST /internal/user-phone) */
async function sharePhone(page: Page, user: { id: number; first_name: string }, phone: string) {
  const res = await page.request.post("http://127.0.0.1:4100/api/internal/user-phone", {
    headers: { "x-internal-key": internalKey(process.env.BOT_TOKEN ?? "") },
    data: { from: user, contact: { phone_number: phone, user_id: user.id } },
  });
  expect(await res.json()).toEqual({ status: "merged" });
}

test("ustoz ro'yxatida topildi: «Bu sizmisiz?», tasdiqlagach ism so'ralmaydi va guruh ochiladi", async ({ page }) => {
  const roster = await rosterStudent("Dilnoza");
  const user = { id: newTgId(), first_name: "tg_nick" };
  await sharePhone(page, user, roster.phone);
  await openAsTelegram(page, user);
  const screen = page.getByTestId("entry-claim");
  await expect(screen.getByRole("heading", { name: "Bu sizmisiz?" })).toBeVisible();
  await expect(screen).toContainText("Raqamingiz ustoz roʻyxatidagi oʻquvchiga mos keldi.");
  await expect(screen).toContainText("Dilnoza Allayarova");
  await expect(screen).toContainText(`${roster.group} guruhi`);
  // Tasdiqlamaguncha natijalar ochilmaydi
  await expect(page.getByRole("navigation")).toHaveCount(0);
  await page.getByRole("button", { name: "Ha, bu men" }).click();
  await expect(page.getByRole("heading", { name: "Salom, Dilnoza" })).toBeVisible();
  await expect(page.getByText(`${roster.group} guruhi`)).toBeVisible();
  // Qayta ochilganda so'ralmaydi
  await openAsTelegram(page, user);
  await expect(page.getByRole("heading", { name: "Salom, Dilnoza" })).toBeVisible();
  await expect(screen).toHaveCount(0);
});

test("«Yo'q, boshqa odam»: ustozga xabar ketgani aytiladi, keyin ilova ochiladi", async ({ page }) => {
  const roster = await rosterStudent("Jasur");
  const user = { id: newTgId(), first_name: "tg_nick" };
  await sharePhone(page, user, roster.phone);
  await openAsTelegram(page, user);
  await page.getByRole("button", { name: "Yoʻq, boshqa odam" }).click();
  const denied = page.getByTestId("entry-claim-denied");
  await expect(denied.getByRole("heading", { name: "Ustozga xabar berdik" })).toBeVisible();
  await expect(denied).toContainText("Ustoz tekshirib, toʻgʻrilaydi");
  await page.getByRole("button", { name: "Davom etish" }).click();
  await expect(page.getByRole("navigation", { name: "Asosiy menyu" })).toBeVisible();
  await openAsTelegram(page, user);
  await expect(page.getByTestId("entry-claim")).toHaveCount(0);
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

    const claim = await sizedPage(browser, size);
    const roster = await rosterStudent("Dilnoza");
    const claimer = { id: newTgId(), first_name: "tg_nick" };
    await sharePhone(claim, claimer, roster.phone);
    await openAsTelegram(claim, claimer);
    await expect(claim.getByTestId("entry-claim")).toContainText("Dilnoza Allayarova");
    expect(await overflowX(claim)).toBeLessThanOrEqual(0);
    await shot(claim, "r04d", `kirish-bu-sizmisiz-${size.name}`);
    await claim.context().close();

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
