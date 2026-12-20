import { expect, test, type Page } from "@playwright/test";
import type { AdminStudent, AttendanceDay, AttendanceSaveInput } from "@onatili/shared";
import { signInitData } from "@onatili/shared/server";
import { E2E_OWNER } from "../playwright.config";
import { newTgId } from "./telegram";

// R-09: davomat (maket panel-03, panel-04). Kirish haqiqiy API bilan, guruh va o'quvchilar testda beriladi
// (API tomoni apps/api/test da). 67 kishilik guruh: telefonda 5 ekrandan oshmasligi o'lchanadi.

const API = "http://127.0.0.1:4100/api";
const ADMIN = "http://127.0.0.1:5181/admin";
const IP = { "x-real-ip": "10.8.7.7" };
const DATE = new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10);

const student = (i: number): AdminStudent => ({
  userId: `u${i}`,
  studentId: `s${i}`,
  name: `Oʻquvchi ${String(i).padStart(2, "0")}`,
  username: null,
  phone: i === 1 ? "+998900000001" : null,
  groupId: "g1",
  groupName: "Du-Chor-Ju 14:00",
  // Birinchi 39 tasining ota-onasi ulangan
  parents: i <= 39 ? [{ linkId: `l${i}`, status: "APPROVED", name: "Ota", username: null, phone: null, relation: null }] : [],
});
const DAY: AttendanceDay = {
  date: DATE,
  group: { id: "g1", name: "Du-Chor-Ju 14:00", schedule: null, isActive: true, studentCount: 67 },
  rows: Array.from({ length: 67 }, (_, i) => ({ student: student(i + 1), status: null, grade: null, note: null, notifiedAt: null })),
};

async function setup(page: Page) {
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
  await page.route("**/api/admin/today", (r) => r.fulfill({ status: 500, json: {} }));
  await page.route("**/api/admin/groups", (r) => r.fulfill({ json: [DAY.group] }));
  await page.route(/\/api\/admin\/groups\/g1\/attendance\?date=/, (r) => r.fulfill({ json: DAY }));
  await page.route(/\/api\/admin\/groups\/g1\/attendance\/month/, (r) =>
    r.fulfill({
      json: {
        month: DATE.slice(0, 7),
        days: [`${DATE.slice(0, 7)}-01`, `${DATE.slice(0, 7)}-02`],
        rows: DAY.rows.slice(0, 5).map((x, i) => ({
          student: x.student,
          marks: { [`${DATE.slice(0, 7)}-01`]: "PRESENT", [`${DATE.slice(0, 7)}-02`]: i ? "PRESENT" : "ABSENT" },
          grades: { [`${DATE.slice(0, 7)}-01`]: 5 },
        })),
      },
    }),
  );
  const calls = { saved: null as AttendanceSaveInput | null, notified: 0 };
  await page.route(/\/api\/admin\/groups\/g1\/attendance$/, async (r) => {
    if (r.request().method() !== "PUT") return r.fallback();
    calls.saved = r.request().postDataJSON();
    await r.fulfill({ json: { saved: 67, changed: 67 } });
  });
  await page.route(/\/attendance\/notify$/, (r) => {
    calls.notified++;
    return r.fulfill({ json: { notified: 39, students: 39, withoutParent: 28 } });
  });
  return calls;
}

for (const [name, size] of [
  ["390", { width: 390, height: 844 }],
  ["1440", { width: 1440, height: 900 }],
] as const) {
  test(`${name}: 67 kishilik guruh, saqlash va yakun`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: 1, extraHTTPHeaders: IP });
    const page = await ctx.newPage();
    const calls = await setup(page);
    await page.goto(`${ADMIN}/davomat`);
    await expect(page.getByText("67 keldi")).toHaveCount(0);
    await expect(page.getByText("Oʻquvchi 01", { exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("67 keldi")).toBeVisible();
    // Telefonda butun ro'yxat 5 ekrandan oshmaydi (eski ekranda 13 edi)
    if (name === "390") {
      const screens = await page.evaluate(() => document.documentElement.scrollHeight / window.innerHeight);
      expect(screens).toBeLessThanOrEqual(5);
    }
    // 40 px dan kichik bosiladigan joy yo'q
    const small = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("main button, main [role=radio]")]
        .filter((b) => b.offsetParent && (b.offsetHeight < 40 || b.offsetWidth < 40))
        .map((b) => b.outerHTML.slice(0, 80)),
    );
    expect(small).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    await page.screenshot({ path: `e2e/.results/attendance/belgilash-${name}.png` });

    // Hech narsa o'zgartirilmagan: tasdiq so'raladi, saqlanmaydi
    await page.getByRole("button", { name: /39 ota-onaga yuborish/ }).click();
    await expect(page.getByRole("dialog", { name: "Hamma keldimi?" })).toBeVisible();
    expect(calls.saved).toBeNull();
    await page.getByRole("button", { name: "Qaytish" }).click();

    // Kelmadi + baho + izoh
    await page.getByRole("button", { name: "Kelmadi" }).nth(1).click();
    await page.getByRole("button", { name: "Oʻquvchi 01: baho va izoh" }).click();
    await page.getByRole("radio", { name: "4", exact: true }).click();
    await page.getByLabel("Oʻz soʻzingiz bilan").fill("Faol edi");
    await page.getByRole("button", { name: "Tayyor" }).click();
    await expect(page.getByText("66 keldi")).toBeVisible();
    await page.getByRole("button", { name: "Saqlash va 39 ota-onaga yuborish" }).click();

    await expect(page.getByTestId("att-done")).toBeVisible();
    expect(calls.notified).toBe(1);
    const items = calls.saved?.items ?? [];
    expect(items).toHaveLength(67);
    expect(items.find((x) => x.studentId === "s2")).toMatchObject({ status: "ABSENT", grade: null });
    expect(items.find((x) => x.studentId === "s1")).toMatchObject({ status: "PRESENT", grade: 4, note: "Faol edi" });
    await expect(page.getByText("66 keldi, 1 kelmadi")).toBeVisible();
    await expect(page.getByText("39 ota-onaga xabar yuborildi. 28 oʻquvchida ota-ona ulanmagan.")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Ota-onasi ulanmagan (28)" })).toBeVisible();
    await page.screenshot({ path: `e2e/.results/attendance/yakun-${name}.png`, fullPage: true });
    await ctx.close();
  });
}

test("1440: klaviatura — ↑↓, Probel, 1–5, Ctrl+Enter", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, extraHTTPHeaders: IP });
  const page = await ctx.newPage();
  const calls = await setup(page);
  await page.goto(`${ADMIN}/davomat`);
  await expect(page.getByText("Oʻquvchi 01", { exact: true })).toBeVisible({ timeout: 30_000 });
  await page.locator("[data-row]").first().focus();
  await page.keyboard.press("3");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("5");
  await expect(page.getByText("66 keldi")).toBeVisible();
  await page.keyboard.press("Control+Enter");
  await expect(page.getByTestId("att-done")).toBeVisible();
  const items = calls.saved?.items ?? [];
  expect(items.find((x) => x.studentId === "s1")).toMatchObject({ status: "PRESENT", grade: 3 });
  expect(items.find((x) => x.studentId === "s2")).toMatchObject({ status: "ABSENT" });
  expect(items.find((x) => x.studentId === "s3")).toMatchObject({ status: "PRESENT", grade: 5 });
  await ctx.close();
});

test("1440: oylik jadval", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, extraHTTPHeaders: IP });
  const page = await ctx.newPage();
  await setup(page);
  await page.goto(`${ADMIN}/davomat`);
  await page.getByRole("radio", { name: "Oylik" }).click();
  await expect(page.getByRole("columnheader", { name: "Kelgan" })).toBeVisible();
  await expect(page.getByText("1 / 2")).toBeVisible();
  await page.screenshot({ path: "e2e/.results/attendance/oylik-1440.png" });
  await ctx.close();
});
