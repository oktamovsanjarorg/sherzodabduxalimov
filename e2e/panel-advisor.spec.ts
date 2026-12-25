import { expect, test, type Page } from "@playwright/test";
import type { AdminToday } from "@onatili/shared";
import { signInitData } from "@onatili/shared/server";
import { E2E_OWNER } from "../playwright.config";
import { newTgId } from "./telegram";

// R-08 (ikkinchi yarmi): «Yordamchi tavsiyasi» Bugun ichida, Maslahatlar sahifasi, kompyuterda kirish. Panel karkasi va "Bugun" (maket panel-01, panel-02, panel-18). Kirish haqiqiy API bilan, "Bugun" javobi testda beriladi
// (shakli packages/shared AdminToday; API tomoni apps/api/test/admin-today.e2e.test.ts da).

const API = "http://127.0.0.1:4100/api";
const ADMIN = "http://127.0.0.1:5181/admin";
const IP = { "x-real-ip": "10.8.7.8" };

const TODAY: AdminToday = {
  date: "2026-12-18",
  todo: {
    overduePayments: { count: 12, maxDays: 19 },
    receipts: 0,
    newStudents: 3,
    parentRequests: 1,
    waitingMessages: 2,
    grading: 38,
  },
  lessons: [
    { groupId: "g1", name: "Du-Chor-Ju", schedule: "Du-Chor-Ju 9:00", startMin: 540, students: 63, marked: 63, present: 58, state: "DONE" },
    { groupId: "g2", name: "Du-Chor-Ju", schedule: "Du-Chor-Ju 14:00", startMin: 840, students: 67, marked: 0, present: 0, state: "LATER" },
    { groupId: "g3", name: "Du-Chor-Ju", schedule: "Du-Chor-Ju 16:00", startMin: 960, students: 52, marked: 0, present: 0, state: "LATER" },
  ],
  nextLessonGroupId: "g2",
  missed: [],
  mine: { gradedToday: 4, gradedWeek: 19 },
};

async function login(page: Page) {
  const user = JSON.stringify({ id: newTgId(), first_name: "Ustoz", username: E2E_OWNER });
  const initData = signInitData({ auth_date: String(Math.floor(Date.now() / 1000)), user }, process.env.BOT_TOKEN ?? "");
  const res = await fetch(`${API}/auth/telegram`, {
    method: "POST",
    headers: { "content-type": "application/json", ...IP },
    body: JSON.stringify({ initData, admin: true }),
  });
  const session = JSON.stringify({ ...(await res.json()), expiresAt: Date.now() + 864e5 });
  await page.addInitScript(`sessionStorage.setItem("onatili-admin-session", ${JSON.stringify(session)});`);
  await page.route(/telegram\.org/, (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: "" }));
  await page.route("**/api/admin/today", (r) => r.fulfill({ json: TODAY }));
}

const ADVICE = {
  generatedAt: "2026-12-18T09:00:00.000Z",
  pulse: [{ label: "Faol oʻquvchi", value: "212", hint: "7 kunda" }],
  advice: [
    {
      key: "payments:debtors:g1",
      level: "urgent",
      area: "payments",
      title: "12 ta toʻlov kechikkan",
      why: "Eng uzogʻi 19 kun.",
      count: 12,
      action: { label: "Toʻlovlarni ochish", to: "/tolovlar" },
    },
    { key: "a2", level: "important", area: "essays", title: "38 ta esse baholanmagan", why: "Eng eskisi 3 kun.", count: 38 },
    { key: "a3", level: "idea", area: "learning", title: "Takrorlash testi qoʻshing", why: "Gʻoya.", count: 1 },
  ],
};

for (const [name, size] of [
  ["390", { width: 390, height: 844 }],
  ["1440", { width: 1440, height: 900 }],
] as const) {
  test(`${name}: Bugun ichida «Yordamchi tavsiyasi» (gʻoyasiz), Hammasi → Maslahatlar`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: 1, extraHTTPHeaders: IP });
    const page = await ctx.newPage();
    await login(page);
    await page.route("**/api/admin/advisor", (r) => r.fulfill({ json: ADVICE }));
    await page.goto(`${ADMIN}/`);
    await expect(page.getByText("Yordamchi tavsiyasi")).toBeVisible({ timeout: 30_000 });
    // Toʻlov tepada «Kutayotgan ishlar»da bor: tavsiyada takrorlanmaydi
    await expect(page.getByText("38 ta esse baholanmagan")).toBeVisible();
    await expect(page.getByText("12 ta toʻlov kechikkan")).toHaveCount(0);
    await expect(page.getByText("Takrorlash testi qoʻshing")).toHaveCount(0);
    await page.screenshot({ path: `e2e/.results/advisor/bugun-${name}.png` });
    await page.getByRole("link", { name: "Hammasi" }).click();
    await expect(page).toHaveURL(/\/admin\/maslahat/);
    await expect(page.getByRole("heading", { name: "Yordamchi" })).toBeVisible();
    await expect(page.getByText("Takrorlash testi qoʻshing")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    await page.screenshot({ path: `e2e/.results/advisor/maslahat-${name}.png`, fullPage: true });
    await ctx.close();
  });
}

test("Bugun: tavsiya yoʻq boʻlsa blok chiqmaydi", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, extraHTTPHeaders: IP });
  const page = await ctx.newPage();
  await login(page);
  await page.route("**/api/admin/advisor", (r) => r.fulfill({ json: { ...ADVICE, advice: [ADVICE.advice[2]] } }));
  await page.goto(`${ADMIN}/`);
  await expect(page.getByText("Kutayotgan ishlar")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Yordamchi tavsiyasi")).toHaveCount(0);
  await ctx.close();
});

test("1440: kirish sahifasi (sessiyasiz)", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, extraHTTPHeaders: IP });
  const page = await ctx.newPage();
  await page.route(/telegram\.org/, (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: "" }));
  await page.goto(`${ADMIN}/login`);
  await expect(page.getByRole("heading", { name: "Ona tili paneli" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("link", { name: "Botni ochish" })).toBeVisible();
  await expect(page.getByText("brauzer yopilganda tugaydi")).toBeVisible();
  await page.screenshot({ path: "e2e/.results/advisor/kirish-1440.png" });
  await ctx.close();
});
