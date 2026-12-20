import type { Browser, BrowserContextOptions, Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

// Dizayn tizimi ko'rgazmasi (/_kit, packages/ui): ikkala ilovada bir xil sahifa, kirishsiz ochiladi.
export const KIT_APPS = [
  { app: "miniapp", url: "http://127.0.0.1:5180/_kit" },
  { app: "admin", url: "http://127.0.0.1:5181/admin/_kit" },
] as const;

/** Telefon (390) va kompyuter (1440): har redesign bo'lagi shu ikki o'lchamda ko'riladi */
export const KIT_SIZES = [
  { width: 390, height: 844, deviceScaleFactor: 2 },
  { width: 1440, height: 900, deviceScaleFactor: 1 },
] as const;

const SHOTS = "e2e/.results/kit";

/** Sahifani berilgan o'lchamda ochadi, shriftlar yuklanishini kutadi */
export async function openKit(browser: Browser, url: string, size: (typeof KIT_SIZES)[number], options: BrowserContextOptions = {}): Promise<Page> {
  const context = await browser.newContext({
    viewport: { width: size.width, height: size.height },
    deviceScaleFactor: size.deviceScaleFactor,
    locale: "uz-UZ",
    ...options,
  });
  const page = await context.newPage();
  await page.goto(url);
  await page.getByTestId("kit").waitFor();
  await page.evaluate(() => document.fonts.ready);
  return page;
}

/** To'liq sahifa skrinshoti: e2e/.results/kit/<nom>.png (CI artefaktida ham chiqadi) */
export async function shot(page: Page, name: string) {
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
}

/** Hech narsa ekran chetidan chiqmagan (yon tomonga surilmaydi) */
export const overflowX = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
