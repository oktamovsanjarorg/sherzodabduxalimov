import { expect, test, type Browser, type Page } from "@playwright/test";
import type { Me, MyToday } from "@onatili/shared";
import { overflowX, shot, signUpStudent } from "./app";
import { prisma } from "./parent";
import { openAsTelegram } from "./telegram";

// O'quvchi profili (maket ilova-12): guruh nomi va to'lov holati, ism, telefon va yordam shu sahifada. Alohida «Sozlamalar» yo'q.
// Yangi o'quvchi va ism haqiqiy API bilan; guruh o'quvchisining to'lov holatlari testda beriladi (matn qoidasi: shared/profile-text.test.ts).

test.afterAll(() => prisma.$disconnect());
// Fondagi so'rov (har 30 soniyadagi /me) test tugagan paytda yo'lda qolsa, test yiqilmasin
const quiet = (page: Page) => page.unrouteAll({ behavior: "ignoreErrors" });
test.afterEach(({ page }) => quiet(page));

type Payment = NonNullable<MyToday["payment"]>;
const PAID: Payment = { state: "PAID", level: "none", feeUzs: 350000, coveredUntil: "2027-01-10", daysLeft: 16, overdueDays: null };
const DEBTOR: Payment = { state: "DEBTOR", level: "overdue", feeUzs: 350000, coveredUntil: "2026-12-06", daysLeft: null, overdueDays: 19 };

const main = (page: Page) => page.getByTestId("profile-main");
const account = (page: Page) => page.getByTestId("profile-account");
const path = (page: Page) => new URL(page.url()).pathname;

/** Berilgan kenglikdagi alohida oyna; 320 da ekran ham past (kichik telefon) */
const openWidth = async (browser: Browser, width: number) =>
  (
    await browser.newContext({ viewport: { width, height: width === 320 ? 568 : 844 }, deviceScaleFactor: 2, locale: "uz-UZ", timezoneId: "Asia/Tashkent" })
  ).newPage();

/** Guruh o'quvchisi: kirish, /me va "Bugun" javobi testda to'ldiriladi */
async function asGroupStudent(page: Page, payment: Payment, me: Partial<Me> = {}, receipt = false) {
  const student = (u: Me): Me => ({ ...u, phone: "+998901231000", offlineGroup: { name: "Du-Chor-Ju 14:00" }, parentStatus: "APPROVED", ...me });
  await page.route("**/api/auth/telegram", async (route) => {
    const res = await route.fetch();
    const body = (await res.json()) as { user: Me };
    await route.fulfill({ response: res, json: { ...body, user: student(body.user) } });
  });
  await page.route("**/api/me", async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, json: student((await res.json()) as Me) });
  });
  await page.route("**/api/me/today", async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, json: { ...((await res.json()) as MyToday), payment } });
  });
  await page.route("**/api/me/parents", async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, json: { ...(await res.json()), parents: [{ id: "p1", name: "Ona", phone: null, status: "APPROVED" }] } });
  });
  if (receipt)
    await page.route("**/api/billing", async (route) => {
      const res = await route.fetch();
      const pending = { id: "r1", planName: "Oylik toʻlov", amountUzs: 350000, status: "PENDING", reviewNote: null, createdAt: "2026-12-25T10:00:00.000Z" };
      await route.fulfill({
        response: res,
        json: { ...(await res.json()), offline: { groupName: "Du-Chor-Ju 14:00", monthlyFeeUzs: 350000, months: [], pending } },
      });
    });
  await signUpStudent(page, "Dilnoza");
  await page.getByRole("navigation", { name: "Asosiy menyu" }).getByRole("button", { name: "Profil" }).click();
  await account(page).waitFor();
}

test("guruh o'quvchisi: guruhi, to'langan sana, ota-ona va yashirilgan telefon; takror qatorlar yo'q", async ({ page }) => {
  await asGroupStudent(page, PAID);
  const profile = page.getByTestId("student-profile");
  await expect(profile.getByRole("heading", { name: "Dilnoza Sinovchi" })).toBeVisible();
  await expect(profile.locator("header")).toContainText("Du-Chor-Ju 14:00 guruhi");
  await expect(page.getByText("Obuna olinmagan")).toHaveCount(0);
  await expect(main(page).getByRole("listitem")).toHaveText([/^Toʻlov10-yanvargacha toʻlangan$/, /^Ustozga yozish/, /^Ota-onam1 kishi ulangan$/]);
  await expect(account(page).getByRole("listitem")).toHaveText([/^Ism-familiyaDilnoza Sinovchi$/, /^Telefon\+998 90 ••• 10 00$/, /^Yordam/]);
  await expect(page.getByText("+998901231000")).toHaveCount(0);
  for (const old of ["Statistika", "Davomatim", "Sozlamalar", "Rang rejimi"]) await expect(profile.getByText(old)).toHaveCount(0);
  for (const [row, to] of [
    ["Toʻlov", "/subscribe"],
    ["Ustozga yozish", "/chat"],
    ["Ota-onam", "/parents"],
  ] as const) {
    await main(page).getByRole("button", { name: row }).click();
    await expect.poll(() => path(page)).toBe(to);
    await page.goBack();
    await account(page).waitFor();
  }
});

test("qarzdor: summa qizilda; chek yuborilgan bo'lsa, yana to'lash so'ralmaydi", async ({ page, browser }) => {
  await asGroupStudent(page, DEBTOR);
  await expect(main(page)).toContainText("350 000 soʻm toʻlashingiz kerak");
  await expect(main(page).locator("[data-tone]")).toHaveAttribute("data-tone", "bad");
  const sent = await openWidth(browser, 390);
  await asGroupStudent(sent, DEBTOR, {}, true);
  await expect(main(sent)).toContainText("Chekingiz tekshirilmoqda");
  await quiet(sent);
  await sent.context().close();
});

test("haqiqiy API: guruhsiz va obunasiz o'quvchi; ism joyida o'zgaradi va saqlanadi", async ({ page }) => {
  const user = await signUpStudent(page, "Jasur", "/settings");
  // Botdagi eski tugma: Sozlamalar endi profilda
  await expect.poll(() => path(page)).toBe("/profil");
  const profile = page.getByTestId("student-profile");
  await expect(profile.locator("header")).toContainText("Obuna olinmagan");
  await expect(main(page)).toContainText("Tariflar va obuna olish");
  await expect(main(page)).toContainText("Ulanmagan");
  await account(page).getByRole("button", { name: "Ism-familiya" }).click();
  await page.getByLabel("Ism", { exact: true }).fill("J");
  await page.getByRole("button", { name: "Saqlash" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.getByLabel("Ism", { exact: true }).fill("Jasurbek");
  await page.getByRole("button", { name: "Saqlash" }).click();
  await expect(profile.getByRole("heading", { name: "Jasurbek Sinovchi" })).toBeVisible();
  await expect(account(page)).toContainText("Jasurbek Sinovchi");
  await openAsTelegram(page, user, "/profil");
  await expect(profile.getByRole("heading", { name: "Jasurbek Sinovchi" })).toBeVisible();
});

test("telefon: Telegram oynasi ochiladi, bot saqlagach yangi raqam chiqadi; yordam botni ochadi", async ({ page }) => {
  const user = await signUpStudent(page, "Raqam", "/profil");
  await expect(account(page)).toContainText("Ulanmagan, ulash uchun bosing");
  // Bot ishini test bajaradi: raqam ulashilgach bazaga yoziladi
  await page.exposeFunction("botSavesPhone", async () => {
    await prisma.user.update({ where: { telegramId: BigInt(user.id) }, data: { phone: `+99890${String(user.id).slice(-7)}` } });
  });
  await page.evaluate(() => {
    const app = window.Telegram?.WebApp as unknown as { requestContact: (cb: (ok: boolean) => void) => void };
    app.requestContact = (cb) => void (window as unknown as { botSavesPhone: () => Promise<void> }).botSavesPhone().then(() => cb(true));
  });
  await account(page).getByRole("button", { name: "Telefon" }).click();
  await expect(account(page)).toContainText("Yangilanmoqda…");
  await expect(account(page)).toContainText(/\+998 90 ••• \d\d \d\d/, { timeout: 10_000 });
  await account(page).getByRole("button", { name: "Yordam" }).click();
  const opened = await page.evaluate(() => (window as unknown as { __openedLink?: string }).__openedLink);
  expect(opened).toMatch(/^https:\/\/t\.me\/[^?]+$/);
});

for (const width of [320, 390, 1440]) {
  test(`${width}px: uzun ism va qarz, yorug' va tungi rejim, ism ochiq holatda hech narsa chetdan chiqmaydi`, async ({ browser }) => {
    const page = await openWidth(browser, width);
    await asGroupStudent(page, DEBTOR, { firstName: "Abdurahmonjon", lastName: "Abdullajonova-Xudoyberganova" });
    await page.waitForLoadState("networkidle");
    for (const scheme of ["light", "dark"]) {
      await page.evaluate((s) => (document.documentElement.dataset.scheme = s), scheme);
      expect(await overflowX(page), scheme).toBeLessThanOrEqual(0);
      await shot(page, "profil", `${width}-${scheme}`);
    }
    for (const row of await page.getByTestId("student-profile").getByRole("button").all()) expect((await row.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    await account(page).getByRole("button", { name: "Ism-familiya" }).click();
    expect(await overflowX(page)).toBeLessThanOrEqual(0);
    await shot(page, "profil", `${width}-ism`);
    // Klaviatura ochiq (ekran past): pastki menyu yashirinadi, yozilayotgan maydon koʻrinib turadi
    await page.setViewportSize({ width, height: width === 320 ? 310 : 460 });
    await page.getByLabel("Familiya").focus();
    const gap = () =>
      page.evaluate(() => {
        const nav = document.querySelector("nav")?.getBoundingClientRect();
        const field = document.activeElement?.getBoundingClientRect();
        return field && field.top >= 0 ? (nav?.height ? nav.top : window.innerHeight) - field.bottom : -1;
      });
    await expect.poll(gap).toBeGreaterThanOrEqual(0);
    await quiet(page);
    await page.context().close();
  });
}
