import { expect, test } from "@playwright/test";
import { signInitData } from "@onatili/shared/server";
import { E2E_OWNER } from "../playwright.config";
import { newTgId } from "./telegram";

// «Ko'rib chiqish» navbati: yangi / eski / arxiv bo'limlari va ommaviy amallar (390 va 1440 px)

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
    await page.goto(`${ADMIN}/oquvchilar/korib-chiqish`);
    const card = (n: string) => page.getByRole("region", { name: `E2E ${n}` });
    for (const n of names) await expect(card(n)).toBeVisible({ timeout: 30_000 });

    await page.getByRole("button", { name: "Tanlash" }).click();
    for (const n of names) await page.getByRole("checkbox", { name: `E2E ${n}: belgilash` }).click();
    await expect(page.getByText("Belgilandi: 2")).toBeVisible();
    await page.screenshot({ path: `e2e/.results/review-queue-${width}.png`, fullPage: false });

    await page.getByRole("button", { name: "Belgilanganlar: yana amallar" }).click();
    await page.getByRole("button", { name: "Arxivga olish" }).click();
    for (const n of names) await expect(card(n)).toHaveCount(0);
    await page.getByRole("radio", { name: /Arxiv/ }).click();
    await expect(card(names[0] ?? "")).toBeVisible();

    // arxivdan qaytarish
    await page.getByRole("button", { name: `E2E ${names[0]}: yana amallar` }).click();
    await page.getByRole("button", { name: /Navbatga qaytarish/ }).click();
    await expect(card(names[0] ?? "")).toHaveCount(0);
    await page.getByRole("radio", { name: /Yangi/ }).click();
    await expect(card(names[0] ?? "")).toBeVisible();
    await ctx.close();
  });
}
