import { expect, test } from "@playwright/test";
import { newTgId, openAsTelegram } from "./telegram";

/**
 * Oxirgi ma'lum holat (apps/miniapp/src/lib/query-cache.ts): qayta ochilganda bosh sahifa server javobini kutmaydi.
 * /api/stats javobi atay kechiktiriladi: kesh bo'lmasa, karta o'rnida skeleton turardi.
 */
test("qayta ochilganda bosh sahifa keshdan darhol, yangisi fonda", async ({ page }) => {
  const user = { id: newTgId(), first_name: "Kesh" };
  await openAsTelegram(page, user);
  await page.getByLabel("Ism", { exact: true }).fill("Kesh");
  await page.getByLabel("Familiya").fill("Oquvchi");
  await page.getByRole("button", { name: "Davom etish" }).click();
  const card = page.getByText("Birinchi darsni ochish");
  await expect(card).toBeVisible();
  // Saqlash 1 s kechiktirilgan (bir nechta javob bitta yozuvda)
  await expect.poll(() => page.evaluate((id) => localStorage.getItem(`onatili-q:${id}`)?.includes('"stats"') ?? false, user.id)).toBe(true);

  let release!: () => void;
  const held = new Promise<void>((done) => (release = done));
  await page.route("**/api/stats", async (r) => {
    await held;
    await r.continue();
  });
  await page.reload();
  await expect(card).toBeVisible({ timeout: 5000 });
  await expect(page.locator(".skeleton")).toHaveCount(0);
  release();
});

test("boshqa Telegram akkaunt birovning keshini ko'rmaydi", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("onatili-q:1", JSON.stringify({ build: "x", savedAt: Date.now(), entries: [] }));
  });
  const user = { id: newTgId(), first_name: "Boshqa" };
  await openAsTelegram(page, user);
  await expect(page.getByRole("heading", { name: "Ism-familiyangizni yozing" })).toBeVisible();
  // Birinchi saqlashda boshqa akkauntlarning yozuvi o'chiriladi
  await page.getByLabel("Ism", { exact: true }).fill("Boshqa");
  await page.getByLabel("Familiya").fill("Oquvchi");
  await page.getByRole("button", { name: "Davom etish" }).click();
  await expect(page.getByText("Birinchi darsni ochish")).toBeVisible();
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("onatili-q:")))).toEqual([`onatili-q:${user.id}`]);
});
