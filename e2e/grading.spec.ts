import { PrismaClient } from "@onatili/db";
import { signInitData } from "@onatili/shared/server";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { E2E_OWNER } from "../playwright.config";
import { shot } from "./app";
import { newTgId } from "./telegram";

// R-10: baholash. Navbat, yagona ekran (390 va 1440), klaviatura, qoralama (T-07), band qilish (F-06).
// Haqiqiy API bilan; ishlar to'g'ridan-to'g'ri bazaga yoziladi (ustozga yuborilgan, matnli esse).

const API = "http://127.0.0.1:4100/api";
const ADMIN = "http://127.0.0.1:5181/admin";
const IP = { "x-real-ip": "10.8.7.9" };
const prisma = new PrismaClient();
const PROMPT = "E2E baholash: kitob oʻqish odat boʻlishi kerakmi?";
const TEXT = "Kitob oʻqish insonni boyitadi. ".repeat(20);

async function signIn(page: Page, firstName: string, username?: string) {
  const tgId = newTgId();
  const user = JSON.stringify({ id: tgId, first_name: firstName, ...(username ? { username } : {}) });
  const initData = signInitData({ auth_date: String(Math.floor(Date.now() / 1000)), user }, process.env.BOT_TOKEN ?? "");
  // Har kirish o'z "IP"si bilan: kirish tezligi cheklovi (daqiqasiga 30) boshqa testlarga tegmasin
  const ip = { "x-real-ip": `10.8.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` };
  const login = () =>
    fetch(`${API}/auth/telegram`, { method: "POST", headers: { "content-type": "application/json", ...ip }, body: JSON.stringify({ initData, admin: true }) });
  let res = await login();
  if (!username) {
    // Yordamchi: ESSAYS ruxsati bilan
    const u = await prisma.user.findFirstOrThrow({ where: { telegramId: BigInt(tgId) } });
    await prisma.user.update({ where: { id: u.id }, data: { role: "ASSISTANT", permissions: ["ESSAYS"] } });
    res = await login();
  }
  const session = JSON.stringify({ ...(await res.json()), expiresAt: Date.now() + 864e5 });
  await page.addInitScript(`sessionStorage.setItem("onatili-admin-session", ${JSON.stringify(session)});`);
  await page.route(/telegram\.org/, (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: "" }));
}

async function newPage(browser: Browser, width: number, height: number) {
  const ctx = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: width < 600 ? 2 : 1,
    locale: "uz-UZ",
    timezoneId: "Asia/Tashkent",
    extraHTTPHeaders: IP,
  });
  return ctx.newPage();
}

let ids: string[] = [];
test.beforeAll(async () => {
  ids = [];
  for (const name of ["Aziza", "Bekzod"]) {
    const u = await prisma.user.create({ data: { telegramId: BigInt(newTgId()), firstName: `${name} E2Egrade`, role: "STUDENT" } });
    const e = await prisma.essay.create({ data: { userId: u.id, mode: "TEACHER", status: "SUBMITTED", prompt: PROMPT, text: TEXT, imageUrls: [] } });
    ids.push(e.id);
    // Navbat tartibi: avval Aziza
    await new Promise((r) => setTimeout(r, 30));
  }
});
test.afterAll(async () => {
  await prisma.user.deleteMany({ where: { firstName: { endsWith: "E2Egrade" } } });
  await prisma.$disconnect();
});

test("1440: navbat, klaviaturada baholash, qoralama tiklanadi, Ctrl+Enter keyingisiga o'tkazadi", async ({ browser }) => {
  const page = await newPage(browser, 1440, 900);
  await signIn(page, "Ustoz", E2E_OWNER);
  await page.goto(`${ADMIN}/baholash`);
  await expect(page.getByRole("heading", { name: "Baholash", exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("row", { name: /Aziza E2Egrade/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Navbatdan boshlash" })).toBeEnabled();
  await shot(page, "grading", "queue-1440");

  await page
    .getByRole("row", { name: /Aziza E2Egrade/ })
    .getByRole("link")
    .click();
  await expect(page).toHaveURL(new RegExp(`/baholash/ish/essay/${ids[0]}`));
  const bands = page.locator("[data-band]");
  await expect(bands).toHaveCount(12);
  // Birinchi band fokusda: 0 1 2 bilan baholanadi, fokus keyingisiga o'tadi
  await expect(bands.first()).toBeFocused();
  for (let i = 0; i < 5; i++) await page.keyboard.press("2");
  await expect(page.locator("[data-band] [aria-pressed=true]")).toHaveCount(5);
  await expect(page.getByRole("button", { name: /^Saqlash va keyingisi/ })).toBeDisabled();

  // T-07: sahifa yangilansa yarim to'ldirilgan forma joyida
  await page.waitForTimeout(500);
  await page.reload();
  await expect(page.getByText("Yarim qolgan bahoyingiz tiklandi")).toBeVisible();
  await expect(page.locator("[data-band] [aria-pressed=true]")).toHaveCount(5);

  for (let i = 5; i < 12; i++) {
    await bands.nth(i).focus();
    await page.keyboard.press(i === 11 ? "Shift+Digit1" : "2");
  }
  // Shift+1 = 1,5: oxirgi band yarimlik
  await expect(page.getByRole("button", { name: "Saqlash va keyingisi, 23,5 ball" })).toBeEnabled();
  await page.getByLabel(/^Izoh/).fill("Yaxshi esse. Vergulga eʼtibor bering.");
  await shot(page, "grading", "grade-1440");
  await page.keyboard.press("Control+Enter");
  await expect(page).toHaveURL(new RegExp(`/baholash/ish/essay/${ids[1]}`), { timeout: 15_000 });
  await expect(page.getByRole("heading", { name: /Bekzod E2Egrade/ })).toBeVisible();

  const review = await prisma.essayReview.findFirstOrThrow({ where: { essayId: ids[0], source: "TEACHER" } });
  expect(review.totalScore).toBe(23.5);
  expect(review.feedback).toContain("Vergulga");
  // Saqlangach qoralama o'chadi
  await page.goBack();
  await expect(page.getByText("Yarim qolgan bahoyingiz tiklandi")).toHaveCount(0);
});

test("390: boshqa xodim ochgan ish band ko'rinadi (F-06), mezon telefonda 40 px dan kichik emas", async ({ browser }) => {
  const owner = await newPage(browser, 1440, 900);
  await signIn(owner, "Ustoz", E2E_OWNER);
  await owner.goto(`${ADMIN}/baholash/ish/essay/${ids[1]}`);
  await expect(owner.getByRole("heading", { name: /Bekzod E2Egrade/ })).toBeVisible({ timeout: 30_000 });

  const phone = await newPage(browser, 390, 844);
  await signIn(phone, "Nodira");
  await phone.goto(`${ADMIN}/baholash`);
  await expect(phone.getByRole("heading", { name: "Baholash", exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(phone.getByText("Ustoz ochgan").locator("visible=true").first()).toBeVisible();
  await shot(phone, "grading", "queue-390");

  await phone.goto(`${ADMIN}/baholash/ish/essay/${ids[1]}`);
  await expect(phone.getByText("bu ishni ochgan")).toBeVisible({ timeout: 30_000 });
  await phone.getByRole("button", { name: "Baribir ochish" }).click();
  await expect(phone.getByText("bu ishni ochgan")).toHaveCount(0);
  await phone.getByRole("radio", { name: "Mezon" }).click();
  const small = await phone.locator("[data-band] button").evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().height < 40).length);
  expect(small).toBe(0);
  const wide = await phone.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  expect(wide).toBe(false);
  await shot(phone, "grading", "grade-390");
  await phone.getByRole("radio", { name: "Varaq" }).click();
  await shot(phone, "grading", "sheet-390");
});
