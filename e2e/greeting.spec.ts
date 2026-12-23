import { expect, test, type Page } from "@playwright/test";
import { signInitData } from "@onatili/shared/server";
import { E2E_OWNER } from "../playwright.config";
import { newTgId } from "./telegram";

// Bir martalik tabrik daftari. Kimga va qachon ochilishi: apps/api/test/greeting.e2e.test.ts. Bu yerda ko'rinishi va varaqlash.

const API = "http://127.0.0.1:4100/api";
const ADMIN = "http://127.0.0.1:5181/admin";
const IP = { "x-real-ip": "10.8.7.7" };

async function login(page: Page, open: boolean) {
  const user = JSON.stringify({ id: newTgId(), first_name: "Ustoz", username: E2E_OWNER });
  const initData = signInitData({ auth_date: String(Math.floor(Date.now() / 1000)), user }, process.env.BOT_TOKEN ?? "");
  const res = await fetch(`${API}/auth/telegram`, {
    method: "POST",
    headers: { "content-type": "application/json", ...IP },
    body: JSON.stringify({ initData, admin: true }),
  });
  const session = JSON.stringify({ ...(await res.json()), expiresAt: Date.now() + 864e5 });
  await page.addInitScript(`sessionStorage.setItem("onatili-admin-session", ${JSON.stringify(session)});`);
  if (open) await page.route("**/api/admin/greeting", (r) => r.fulfill({ json: { open: true, students: 537, parents: 264 } }));
}

for (const [name, size] of [
  ["390", { width: 390, height: 760 }],
  ["1440", { width: 1440, height: 900 }],
] as const) {
  test(`${name}: daftar ochiladi, varaqlanadi, oxirida panel qoladi`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: 1, extraHTTPHeaders: IP });
    const page = await ctx.newPage();
    await login(page, true);
    let seen = 0;
    await page.route("**/api/admin/greeting/seen", (r) => (seen++, r.fulfill({ json: { ok: true } })));
    await page.goto(`${ADMIN}/`);
    const book = page.getByRole("dialog", { name: "Tabrik daftari" });
    await expect(book.getByText("Tekshirilmagan bitta ish bor")).toBeVisible({ timeout: 30_000 });
    const shot = async (n: number, ms: number) => {
      await page.waitForTimeout(ms); // varaqlash va chizilish tugasin
      await page.screenshot({ path: `e2e/.results/greeting/${name}-${n}.png` });
    };
    await shot(0, 700);
    await book.getByRole("button", { name: "Daftarni ochish" }).click();
    await expect(book.getByText("Ustoz bugun darsda yoʻq.")).toBeVisible();
    await shot(1, 1600);
    await book.getByRole("button", { name: "Keyingi bet" }).click();
    await expect(book.getByText("yashaydi.")).toBeVisible();
    await shot(2, 3600);
    await book.getByRole("button", { name: "Keyingi bet" }).click();
    await expect(book.getByText("537")).toBeVisible();
    await shot(3, 1200);
    // Ikki marta tez bosish: tilak beti o'tib ketmaydi, daftar «o'qildi» bo'lmaydi
    await book.getByRole("button", { name: "Keyingi bet" }).dblclick();
    await expect(book.getByText("Toʻyingiz muborak, ustoz!")).toBeVisible();
    await shot(4, 4000);
    expect(seen).toBe(0);
    await book.getByRole("button", { name: "Panelga oʻtish" }).click();
    await expect(book).toHaveCount(0);
    await expect.poll(() => seen).toBe(1);
    await expect(page.getByRole("heading", { name: "Bugun", exact: true })).toBeVisible();
    await ctx.close();
  });
}

test("ochilmagan egaga hech narsa chiqmaydi, ?tabrik esa namunani ko'rsatadi", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 760 }, extraHTTPHeaders: IP });
  const page = await ctx.newPage();
  await login(page, false);
  const answered = page.waitForResponse("**/api/admin/greeting");
  await page.goto(`${ADMIN}/`);
  expect((await (await answered).json()).open).toBe(false);
  await expect(page.getByRole("heading", { name: "Bugun", exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("dialog", { name: "Tabrik daftari" })).toHaveCount(0);
  await page.goto(`${ADMIN}/?tabrik`);
  const book = page.getByRole("dialog", { name: "Tabrik daftari" });
  await expect(book).toBeVisible();
  await book.getByRole("button", { name: "Keyinroq" }).click();
  await expect(book).toHaveCount(0);
  await ctx.close();
});
