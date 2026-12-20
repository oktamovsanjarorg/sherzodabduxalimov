import { expect, test } from "@playwright/test";
import { signInitData } from "@onatili/shared/server";
import { E2E_OWNER } from "../playwright.config";
import { newTgId } from "./telegram";

// «Ko'rib chiqish» navbati: faol / eski / arxiv bo'limlari va ommaviy amallar (390 va 1440 px)

const API = "http://127.0.0.1:4100/api";
const ADMIN = "http://127.0.0.1:5181/admin";
const IP = { "x-real-ip": "10.77.5.9" };

const initData = (id: number, firstName: string, username?: string) =>
  signInitData(
    { auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify({ id, first_name: firstName, ...(username ? { username } : {}) }) },
    process.env.BOT_TOKEN ?? "",
  );

async function login(firstName: string, username?: string) {
  const res = await fetch(`${API}/auth/telegram`, {
    method: "POST",
    headers: { "content-type": "application/json", ...IP },
    body: JSON.stringify({ initData: initData(newTgId(), firstName, username), admin: !!username }),
  });
  if (!res.ok) throw new Error(`login: HTTP ${res.status}`);
  return (await res.json()) as { token: string };
}

for (const width of [390, 1440]) {
  test(`${width}px: navbat bo'limlari, tanlab arxivga olish va qaytarish`, async ({ browser }) => {
    const owner = await login("Ustoz", E2E_OWNER);
    const names = [`Queueone${width}`, `Queuetwo${width}`];
    for (const n of names) await login(`E2E ${n}`);
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, extraHTTPHeaders: IP });
    await ctx.route(/telegram\.org/, (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: "" }));
    await ctx.addInitScript(`sessionStorage.setItem("onatili-admin-session", ${JSON.stringify(JSON.stringify({ ...owner, expiresAt: Date.now() + 864e5 }))});`);
    const page = await ctx.newPage();
    const inbox = page.locator("section.card").first();
    await page.goto(`${ADMIN}/students`);
    await page.getByRole("button", { name: /Koʻrib chiqish kerak/ }).click();
    await expect(page.getByRole("tab", { name: /Faol/ })).toBeVisible();
    await expect(page.getByRole("tab", { name: /Eski soʻrovlar/ })).toBeVisible();
    for (const n of names) await expect(inbox.getByText(`E2E ${n}`).first()).toBeVisible();

    await page.getByLabel(`E2E ${names[0]} ni tanlash`).check();
    await page.getByLabel(`E2E ${names[1]} ni tanlash`).check();
    await expect(page.getByText("Tanlandi: 2")).toBeVisible();
    await page.screenshot({ path: `e2e/.results/review-queue-${width}.png`, fullPage: false });

    await page.getByRole("button", { name: "Arxivga" }).first().click();
    await expect(inbox.getByText(`E2E ${names[0]}`)).toHaveCount(0);
    await page.getByRole("tab", { name: /Arxiv/ }).click();
    await expect(inbox.getByText(`E2E ${names[0]}`).first()).toBeVisible();

    // arxivdan qaytarish
    await page.getByLabel(`E2E ${names[0]} ni tanlash`).check();
    await page.getByRole("button", { name: /Navbatga qaytarish/ }).click();
    await page.getByRole("tab", { name: /Faol/ }).click();
    await expect(inbox.getByText(`E2E ${names[0]}`).first()).toBeVisible();
    await ctx.close();
  });
}
