import type { Browser, Locator, Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { newTgId, openAsTelegram, type TgUser } from "./telegram";

/** Redesign bo'laklari shu ikki o'lchamda ko'riladi: telefon va kompyuter */
export const APP_SIZES = [
  { name: "390", width: 390, height: 844, deviceScaleFactor: 2 },
  { name: "1440", width: 1440, height: 900, deviceScaleFactor: 1 },
] as const;

/** Yangi o'quvchi: Telegram'dan kiradi va ismini yozadi. Ilova bosh sahifada qoladi */
export async function signUpStudent(page: Page, firstName: string, path = "/"): Promise<TgUser> {
  const user = { id: newTgId(), first_name: firstName };
  await openAsTelegram(page, user);
  await page.getByLabel("Ism", { exact: true }).fill(firstName);
  await page.getByLabel("Familiya").fill("Sinovchi");
  await page.getByRole("button", { name: "Davom etish" }).click();
  await page.getByRole("navigation", { name: "Asosiy menyu" }).waitFor();
  if (path !== "/") await openAsTelegram(page, user, path);
  return user;
}

/** Berilgan o'lchamdagi yangi sahifa (har biri alohida brauzer konteksti) */
export async function sizedPage(browser: Browser, size: { width: number; height: number; deviceScaleFactor: number }): Promise<Page> {
  const context = await browser.newContext({
    viewport: { width: size.width, height: size.height },
    deviceScaleFactor: size.deviceScaleFactor,
    locale: "uz-UZ",
    timezoneId: "Asia/Tashkent",
  });
  return context.newPage();
}

/** Skrinshot: e2e/.results/<papka>/<nom>.png (CI artefaktida ham chiqadi) */
export async function shot(page: Page, dir: string, name: string) {
  mkdirSync(`e2e/.results/${dir}`, { recursive: true });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `e2e/.results/${dir}/${name}.png`, fullPage: true });
}

/** Hech narsa ekran chetidan chiqmagan (yon tomonga surilmaydi) */
export const overflowX = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** Element ekranda qayerda turibdi (koʻrinmasa test yiqiladi) */
export async function boxOf(target: Locator) {
  const box = await target.boundingBox();
  if (!box) throw new Error("Element ekranda yoʻq");
  return box;
}
