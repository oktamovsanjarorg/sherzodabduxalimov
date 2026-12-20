import { expect, test, type Page } from "@playwright/test";
import type { AdminToday } from "@onatili/shared";
import { signInitData } from "@onatili/shared/server";
import { E2E_OWNER } from "../playwright.config";
import { newTgId } from "./telegram";

// R-08: panel karkasi va "Bugun" (maket panel-01, panel-02, panel-18). Kirish haqiqiy API bilan, "Bugun" javobi testda beriladi
// (shakli packages/shared AdminToday; API tomoni apps/api/test/admin-today.e2e.test.ts da).

const API = "http://127.0.0.1:4100/api";
const ADMIN = "http://127.0.0.1:5181/admin";
const IP = { "x-real-ip": "10.8.7.6" };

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

for (const [name, size] of [
  ["390", { width: 390, height: 844 }],
  ["1440", { width: 1440, height: 900 }],
] as const) {
  test(`${name}: Bugun — keyingi dars, kutayotgan ishlar, darslar`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: 1, extraHTTPHeaders: IP });
    const page = await ctx.newPage();
    await login(page);
    await page.goto(`${ADMIN}/`);
    await expect(page.getByRole("heading", { name: "Bugun", exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("Keyingi dars 14:00 da")).toBeVisible();
    await expect(page.getByRole("link", { name: /Esse baholanmagan/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /Toʻlov kechikkan/ })).toBeVisible();
    await expect(page.getByText("Olindi, 58 keldi")).toBeVisible();
    // Ko'rsatkichlar (dars, test, savol soni) endi yo'q
    await expect(page.getByText("Koʻrsatkichlar")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    await page.screenshot({ path: `e2e/.results/shell/bugun-${name}.png` });
    await ctx.close();
  });
}

test("eski manzil yangisiga o'tadi, so'rov qatori saqlanadi", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, extraHTTPHeaders: IP });
  const page = await ctx.newPage();
  await login(page);
  await page.goto(`${ADMIN}/payments?tab=PENDING`);
  await expect(page).toHaveURL(/\/admin\/tolovlar\?tab=PENDING/);
  await page.goto(`${ADMIN}/trash`);
  await expect(page).toHaveURL(/\/admin\/ochirilganlar/);
  await expect(page.getByRole("heading", { name: "Oʻchirilganlar" })).toBeVisible();
  await ctx.close();
});

test("390: ☰ «Yana» ochadi, ega uchun Koʻrish rejimi bor", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, extraHTTPHeaders: IP });
  const page = await ctx.newPage();
  await login(page);
  await page.goto(`${ADMIN}/`);
  await page.getByRole("button", { name: "Yana" }).click();
  await expect(page).toHaveURL(/\/admin\/yana/);
  await expect(page.getByText("Koʻrish rejimi")).toBeVisible();
  await expect(page.getByText("Oʻchirilganlar")).toBeVisible();
  await page.screenshot({ path: "e2e/.results/shell/yana-390.png" });
  await ctx.close();
});
