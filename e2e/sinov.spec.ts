import { PrismaClient } from "@onatili/db";
import { signInitData } from "@onatili/shared/server";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { E2E_OWNER } from "../playwright.config";
import { overflowX, shot } from "./app";
import { newTgId } from "./telegram";

// R-11: sinov. 4 qadam, ismlarni birma-bir bog'lash (1/2/3 tugmalari), «ro'yxatda yo'q (begona)», e'lon tugmasi (390 va 1440).
// Haqiqiy API bilan; sinov va o'quvchilar to'g'ridan-to'g'ri bazaga yoziladi.

const API = "http://127.0.0.1:4100/api";
const ADMIN = "http://127.0.0.1:5181/admin";
const prisma = new PrismaClient();
const CODE = "E2ESINOV";
const LIST_CODE = "E2ESINOVLIST";
const TAG = "E2Esinov";
let testId = "";

async function signIn(page: Page) {
  const user = JSON.stringify({ id: newTgId(), first_name: "Ustoz", username: E2E_OWNER });
  const initData = signInitData({ auth_date: String(Math.floor(Date.now() / 1000)), user }, process.env.BOT_TOKEN ?? "");
  const ip = { "x-real-ip": `10.9.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` };
  const res = await fetch(`${API}/auth/telegram`, {
    method: "POST",
    headers: { "content-type": "application/json", ...ip },
    body: JSON.stringify({ initData, admin: true }),
  });
  const session = JSON.stringify({ ...(await res.json()), expiresAt: Date.now() + 864e5 });
  await page.addInitScript(`sessionStorage.setItem("onatili-admin-session", ${JSON.stringify(session)});`);
  await page.route(/telegram\.org/, (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: "" }));
}

async function newPage(browser: Browser, width: number, height: number) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: width < 600 ? 2 : 1, locale: "uz-UZ", timezoneId: "Asia/Tashkent" });
  return ctx.newPage();
}

async function student(firstName: string, lastName: string, telegram = false) {
  const u = await prisma.user.create({ data: { firstName, lastName, role: "STUDENT", telegramId: telegram ? BigInt(newTgId()) : null } });
  const s = await prisma.studentProfile.create({ data: { userId: u.id, note: TAG, parentLinkCode: `${TAG}-${u.id}` } });
  return s.id;
}

async function cleanup() {
  await prisma.externalTest.deleteMany({ where: { code: { in: [CODE, LIST_CODE] } } });
  await prisma.user.deleteMany({ where: { student: { note: TAG } } });
  // «Yangi o'quvchi qilib qo'shish» yaratgan (guruhsiz, izohsiz) yozuv
  await prisma.user.deleteMany({ where: { firstName: "Botir", lastName: "Zokirov", telegramId: null } });
}

function row(testId: string, name: string, studentId: string | null, essayScore: number | null, percent = 66.7) {
  return {
    testId,
    key: `name:${name.toLowerCase()}`,
    name,
    studentId,
    correct: 30,
    wrong: 10,
    blank: 5,
    score: 30,
    maxScore: 45,
    percent,
    scaledScore: essayScore == null ? null : 60,
    grade: essayScore == null ? null : "B",
    testScore: 40,
    essayScore,
    answers: "c".repeat(45),
  };
}

test.beforeAll(async () => {
  await cleanup();
  const ali = await student("Ali", "Valiyev", true);
  await student("Islom", "Qodirov");
  await student("Islombek", "Qodirov");
  const t = await prisma.externalTest.create({
    data: {
      source: "CSV",
      code: CODE,
      title: "20-dekabr sinovi",
      questionCount: 45,
      rasch: { calibrated: false, n: 4, items: [] },
      takenAt: new Date("2026-12-20"),
    },
  });
  testId = t.id;
  await prisma.externalResult.createMany({
    data: [
      row(t.id, "Valiyev Ali", ali, 20),
      row(t.id, "Qodirov Islombek", null, null, 70),
      row(t.id, "Karimova Dilnoza", null, null, 60),
      row(t.id, "Zokirov Botir", null, 18, 50),
    ],
  });
});
test.afterAll(async () => {
  await cleanup();
  await prisma.$disconnect();
});

test("1440: 4 qadam, ismlarni 1/2/3 tugmalari bilan bog'lash, begona, test qismi va umumiy natija alohida yuboriladi", async ({ browser }) => {
  const page = await newPage(browser, 1440, 900);
  await signIn(page);
  await page.goto(`${ADMIN}/sinovlar/${testId}`);
  const steps = page.getByRole("list", { name: "Sinov qadamlari" });
  await expect(steps).toBeVisible({ timeout: 30_000 });
  await expect(steps).toContainText("3 ta ism topilmadi");
  await expect(steps).toContainText("2 ta baholanmagan");
  await expect(page.getByTestId("written-count")).toContainText("2 / 4");
  await expect(page.getByRole("button", { name: "Test natijasini yuborish" })).toBeEnabled();
  await expect(page.getByRole("group", { name: "2. Yozma ish va umumiy natija" })).toContainText("2 ta yozma ish hali baholanmagan");
  await expect(page.getByTestId("audience")).toContainText("1 oʻquvchi va 0 ota-onaga botda xabar boradi");
  // F-04: AI taklifi standart o'chiq; yoqilsa taxminiy narx ko'rinadi (4 ta ish, hech biri tekshirilmagan: ball qo'yilganlar sanalmaydi)
  await page.getByRole("switch").click();
  await expect(page.getByTestId("ai-cost")).toContainText("taxminan 500 soʻm (2 ta ish)");
  await page.getByRole("switch").click();
  await shot(page, "sinov", "page-1440");

  // Topilmagan ismlar soni bitta joyda: 2-qadamda, «Bogʻlash» tugmasi yonida
  await expect(page.getByText("ta ism topilmadi")).toHaveCount(1);
  await expect(page.getByText(/ta ism (platformadan topilmadi|bogʻlanmagan)/)).toHaveCount(0);
  await steps.getByRole("button", { name: "Bogʻlash" }).click();
  await expect(page.getByTestId("sheet-name")).toHaveText("Qodirov Islombek");
  await expect(page.getByRole("button", { name: /^Islombek Qodirov Guruhsiz/ })).toBeVisible();
  await shot(page, "sinov", "link-1440");
  // 1: eng mos o'quvchiga bog'lash, keyingi ism o'zi ochiladi
  await page.keyboard.press("1");
  await expect(page.getByTestId("sheet-name")).toHaveText("Karimova Dilnoza", { timeout: 15_000 });
  // 3: ro'yxatda yo'q (begona)
  await page.keyboard.press("3");
  await expect(page.getByTestId("sheet-name")).toHaveText("Zokirov Botir", { timeout: 15_000 });
  // 2: yangi o'quvchi oynasi, familiya va ism varaqdan olinadi
  await page.keyboard.press("2");
  await expect(page.getByLabel("Familiya")).toHaveValue("Zokirov");
  await expect(page.getByLabel("Ism", { exact: true })).toHaveValue("Botir");
  await page.getByRole("button", { name: "Bekor qilish" }).click();
  const rows = await prisma.externalResult.findMany({ where: { testId }, select: { name: true, studentId: true, outsider: true } });
  expect(rows.find((r) => r.name === "Qodirov Islombek")?.studentId).not.toBeNull();
  expect(rows.find((r) => r.name === "Karimova Dilnoza")).toMatchObject({ outsider: true, studentId: null });
  expect(rows.find((r) => r.name === "Zokirov Botir")).toMatchObject({ outsider: false, studentId: null });
  // Yangi o'quvchi qilib qo'shish: bog'lanadi
  await page.keyboard.press("2");
  await page.getByRole("button", { name: "Qoʻshib, bogʻlash" }).click();
  await expect(page.getByText("Hamma ism bogʻlangan.")).toBeVisible({ timeout: 15_000 });
  const zokir = await prisma.externalResult.findFirstOrThrow({ where: { testId, name: "Zokirov Botir" }, include: { student: { include: { user: true } } } });
  expect(zokir.student?.user).toMatchObject({ firstName: "Botir", lastName: "Zokirov" });

  await page.getByRole("button", { name: "Sinovga qaytish" }).click();
  await expect(steps).toContainText("Hammasi bogʻlangan");
  // Bog'lanishni uzish: begona yana topilmagan bo'ladi
  await page.getByRole("listitem").filter({ hasText: "Karimova Dilnoza" }).getByRole("button", { name: "Oʻquvchiga bogʻlash yoki uzish" }).click();
  await page.getByRole("button", { name: "Bogʻlanishni uzish" }).click();
  await expect(steps).toContainText("1 ta ism topilmadi");

  // Avval test qismi: baholanmagan yozma ish to'smaydi
  const state = () => prisma.externalTest.findUniqueOrThrow({ where: { id: testId } });
  const testPart = page.getByRole("group", { name: "1. Test qismi" });
  const essayPart = page.getByRole("group", { name: "2. Yozma ish va umumiy natija" });
  await page.getByRole("button", { name: "Test natijasini yuborish" }).click();
  await expect(testPart).toContainText("Yuborilgan:", { timeout: 15_000 });
  await expect(testPart.getByRole("button")).toHaveCount(0);
  await expect(steps).toContainText("Test yuborilgan, umumiy natija qoldi");
  expect((await state()).publishedAt).not.toBeNull();
  expect((await state()).essayPublishedAt).toBeNull();
  await shot(page, "sinov", "publish-1440");
  // Keyin umumiy natija
  await page.getByRole("button", { name: "Umumiy natijani yuborish" }).click();
  // Hammaga yuborildi: karta yoʻqoladi, vaqti 4-qadamda qoladi
  await expect(steps).toContainText("Natija yuborildi", { timeout: 15_000 });
  await expect(steps).toContainText("Umumiy natija: Bugun");
  await expect(essayPart).toHaveCount(0);
  expect((await state()).essayPublishedAt).not.toBeNull();
});

test("390: qadamlar va bog'lash telefonda sig'adi, tugmalar 40 px dan kichik emas", async ({ browser }) => {
  await prisma.externalResult.updateMany({
    where: { testId, name: { in: ["Karimova Dilnoza", "Zokirov Botir"] } },
    data: { studentId: null, outsider: false },
  });
  await prisma.externalTest.update({ where: { id: testId }, data: { publishedAt: null, essayPublishedAt: null } });
  const page = await newPage(browser, 390, 844);
  await signIn(page);
  await page.goto(`${ADMIN}/sinovlar/${testId}`);
  await expect(page.getByRole("list", { name: "Sinov qadamlari" })).toBeVisible({ timeout: 30_000 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)).toBe(false);
  await shot(page, "sinov", "page-390");
  await page.getByRole("list", { name: "Sinov qadamlari" }).getByRole("button", { name: "Bogʻlash" }).click();
  await expect(page.getByTestId("sheet-name")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)).toBe(false);
  const small = await page
    .getByRole("region", { name: "Ismlarni bogʻlash" })
    .getByRole("button")
    .evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().height < 40).length);
  expect(small).toBe(0);
  await shot(page, "sinov", "link-390");
});

// Panel 3 va 4: roʻyxat qatori va bitta sinov (yozma ishsiz, hammaga yuborilgan) tasdiqlangan koʻrinishda
for (const width of [320, 390, 1440]) {
  test(`${width}: roʻyxatda sana, oʻquvchi soni va bajarilmagan ish; sinov sahifasi sigʻadi`, async ({ browser }) => {
    const title = `Roʻyxat sinovi ${width}`;
    const t = await prisma.externalTest.create({
      data: { source: "CSV", code: LIST_CODE, title, questionCount: 45, takenAt: new Date("2025-12-15"), publishedAt: new Date("2025-12-16T15:44:00Z") },
    });
    await prisma.externalResult.createMany({ data: [{ ...row(t.id, "Topilmagan Ism", null, 12), grade: null }] });
    const page = await newPage(browser, width, width === 320 ? 640 : 900);
    await signIn(page);
    await page.goto(`${ADMIN}/sinovlar`);
    const item = page.getByRole("link", { name: title });
    await expect(item).toContainText("15-dekabr, 2025, 1 oʻquvchi, oʻrtacha 66,7%", { timeout: 30_000 });
    await expect(item).toContainText("1 ta ism bogʻlanmagan");
    await expect(item).not.toContainText("Yuborilmagan");
    await expect(page.locator("main")).not.toContainText(/CSV|matrix|import|kod /i);
    // Qidiruv: nom, eski va yangi koʻrinishdagi sana
    const search = page.getByRole("searchbox");
    for (const q of [title, "15.12.2025", "15-dekabr"]) {
      await search.fill(q);
      await expect(item).toBeVisible();
    }
    await page.getByRole("button", { name: "Tozalash" }).click();
    await expect(search).toHaveValue("");
    expect(await overflowX(page)).toBe(0);
    await shot(page, "sinov", `list-${width}`);
    await page.getByRole("button", { name: "Sinov natijasini yuklash" }).click();
    await expect(page.getByRole("dialog", { name: "Sinov natijasini yuklash" })).toBeVisible();
    await page.getByRole("button", { name: "Bekor qilish" }).click();

    await item.click();
    const steps = page.getByRole("list", { name: "Sinov qadamlari" });
    await expect(steps).toContainText("1 ta ism topilmadi");
    await expect(steps).toContainText("Natija yuborildi");
    await expect(page.getByRole("region", { name: "Natijani yuborish" })).toHaveCount(0);
    expect(await overflowX(page)).toBe(0);
    // Telefonda qadamlar qatorma-qator, kompyuterda yonma-yon
    const tops = await steps.getByRole("listitem").evaluateAll((els) => new Set(els.map((e) => Math.round(e.getBoundingClientRect().top))).size);
    expect(tops).toBe(width === 1440 ? 1 : 4);
    // «Sertifikatsiz» chiziq ustiga chiqmaydi
    const gap = await page
      .getByText("Sertifikatsiz", { exact: true })
      .evaluate((e) => (e.nextElementSibling?.getBoundingClientRect().left ?? 0) - e.getBoundingClientRect().left - e.scrollWidth);
    expect(gap).toBeGreaterThan(4);
    // Oʻchirish avval soʻraydi, «Yoʻq» hech narsani oʻzgartirmaydi
    await page.getByRole("button", { name: "Oʻchirish" }).click();
    await expect(page.getByText("30 kun ichida tiklash mumkin")).toBeVisible();
    expect(await overflowX(page)).toBe(0);
    await shot(page, "sinov", `delete-${width}`);
    await page.getByRole("button", { name: "Yoʻq", exact: true }).click();
    await expect(page.getByRole("button", { name: "Oʻchirish" })).toBeVisible();
    expect(await prisma.externalTest.count({ where: { id: t.id } })).toBe(1);
    await prisma.externalTest.delete({ where: { id: t.id } });
    await page.context().close();
  });
}
