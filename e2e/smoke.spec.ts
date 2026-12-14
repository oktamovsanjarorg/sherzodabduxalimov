import { expect, test } from "@playwright/test";
import { signInitData } from "@onatili/shared/server";
import { E2E_OWNER } from "../playwright.config";
import { newTgId, openAsTelegram } from "./telegram";

// Smoke: prod'ga avtomatik chiqishdan oldin ilova brauzerda ochilishi va kirish ishlashi tekshiriladi.
// Kengroq testlar samarqand-matematika/e2e naqshi bo'yicha shu papkaga qo'shiladi.

test("API sog'lom", async ({ request }) => {
  const res = await request.get("http://127.0.0.1:4100/api/health");
  expect(res.ok()).toBe(true);
});

test("yangi o'quvchi Telegram'dan kiradi, ismini yozadi va bosh sahifaga o'tadi", async ({ page }) => {
  await openAsTelegram(page, { id: newTgId(), first_name: "Smoke" });
  await expect(page.getByRole("heading", { name: "Ism-familiyangizni yozing" })).toBeVisible();
  await page.getByLabel("Ism", { exact: true }).fill("Smoke");
  await page.getByLabel("Familiya").fill("Oquvchi");
  await page.getByRole("button", { name: "Davom etish" }).click();
  await expect(page.getByRole("heading", { name: "Ism-familiyangizni yozing" })).toBeHidden();
  await expect(page.getByText("Kirishda xatolik")).toHaveCount(0);
  await expect(page.getByRole("navigation").first()).toBeVisible();
});

test("ustoz (OWNER_USERNAMES) kirganda TEACHER bo'ladi va admin havolasini oladi", async ({ request }) => {
  const token = process.env.BOT_TOKEN ?? "";
  const user = { id: newTgId(), first_name: "Ustoz", username: E2E_OWNER };
  const initData = signInitData({ auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify(user) }, token);
  const res = await request.post("http://127.0.0.1:4100/api/auth/telegram", { data: { initData, admin: true } });
  expect(res.ok()).toBe(true);
  const body = (await res.json()) as { user: { role: string }; adminUrl?: string | null };
  expect(body.user.role).toBe("TEACHER");
  expect(body.adminUrl).toContain("/admin");
});
