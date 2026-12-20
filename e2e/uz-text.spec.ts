import { expect, test, type Browser, type Page } from "@playwright/test";
import { signInitData } from "@onatili/shared/server";
import { E2E_OWNER } from "../playwright.config";
import { newTgId, openAsTelegram } from "./telegram";

// Yozuv (R-02): interfeys matni oʻ, gʻ (U+02BB) va ʼ (U+02BC) bilan; ma'lumot (ism) kiritilganidek qoladi;
// qidiruv ikkala yozuvni ham topadi. Ko'rinish 390px (telefon) va 1440px (kompyuter) da tekshiriladi.

const API = "http://127.0.0.1:4100/api";
const ADMIN = "http://127.0.0.1:5181/admin";
const IP = { "x-real-ip": `10.7.${Math.floor(Math.random() * 250)}.2` };
/** Eski yozuvdagi ism: bazaga aynan shunday tushadi va shunday ko'rinadi */
const TAG = `Uz${Date.now() % 100000}`;
const NAME = { firstName: `${TAG}G'ulom`, lastName: "Qo'chqorov" };
const FULL = `${NAME.firstName} ${NAME.lastName}`;

/** Interfeysda qolib ketgan eski yozuv: o', g' yoki harflar orasidagi to'g'ri apostrof */
const OLD = /\p{L}['\u2018\u2019`]\p{L}/u;

function initData(id: number, firstName: string, username?: string) {
  const user = JSON.stringify({ id, first_name: firstName, ...(username ? { username } : {}) });
  return signInitData({ auth_date: String(Math.floor(Date.now() / 1000)), user }, process.env.BOT_TOKEN ?? "");
}

async function call<T>(method: string, path: string, token?: string, body?: unknown): Promise<T> {
  const res = await fetch(API + path, {
    method,
    headers: { ...(body ? { "content-type": "application/json" } : {}), ...IP, ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status} ${await res.text()}`);
  return (await res.json().catch(() => ({}))) as T;
}

/** Sahifadagi ko'rinadigan matn, placeholder va title; ma'lumot (test ismi) olib tashlanadi */
async function uiText(page: Page) {
  const text = await page.evaluate(() => {
    const attrs = [...document.querySelectorAll<HTMLElement>("[placeholder], [title], [aria-label]")].flatMap((el) =>
      ["placeholder", "title", "aria-label"].map((a) => el.getAttribute(a) ?? ""),
    );
    return [document.body.innerText, ...attrs].join("\n");
  });
  return text.replaceAll(FULL, "").replaceAll(NAME.firstName, "").replaceAll(NAME.lastName, "");
}

async function expectNewSpelling(page: Page, where: string) {
  const text = await uiText(page);
  const left = text.split("\n").filter((l) => OLD.test(l));
  expect(left, `${where}: eski yozuv qolgan:\n${left.join("\n")}`).toEqual([]);
}

async function adminPage(browser: Browser, owner: { token: string }, width: number) {
  const phone = width < 700;
  const ctx = await browser.newContext({
    viewport: { width, height: phone ? 844 : 900 },
    deviceScaleFactor: 2,
    isMobile: phone,
    hasTouch: phone,
    extraHTTPHeaders: IP,
  });
  await ctx.route(/telegram\.org/, (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: "" }));
  const session = JSON.stringify({ ...owner, expiresAt: Date.now() + 864e5 });
  await ctx.addInitScript(`sessionStorage.setItem("onatili-admin-session", ${JSON.stringify(session)});`);
  return { ctx, page: await ctx.newPage() };
}

test.describe("yozuv: oʻ, gʻ, ʼ", () => {
  test.describe.configure({ timeout: 180_000 });
  let owner: { token: string; user: unknown };
  let studentId: string;

  test.beforeAll(async () => {
    owner = await call("POST", "/auth/telegram", undefined, { initData: initData(newTgId(), "Ustoz", E2E_OWNER), admin: true });
    const phone = `90 ${String(1e6 + Math.floor(Math.random() * 9e6)).replace(/(\d{3})(\d{2})(\d{2})/, "$1 $2 $3")}`;
    studentId = (await call<{ studentId: string }>("POST", "/admin/students", owner.token, { ...NAME, phone })).studentId;
  });

  test.afterAll(async () => {
    if (studentId) await call("DELETE", `/admin/students/${studentId}?force=1`, owner.token).catch(() => {});
  });

  for (const width of [390, 1440]) {
    test(`panel ${width}px: matn yangi yozuvda, ism o'zgarmagan, qidiruv ikkala yozuvda topadi`, async ({ browser }) => {
      const { ctx, page } = await adminPage(browser, owner, width);
      await page.goto(`${ADMIN}/students`);
      const search = page.getByPlaceholder(/Ism, @username/);
      await expect(search).toHaveAttribute("placeholder", "Ism, @username, oʻzining yoki ota-onasining telefoni");
      await expect(page.getByRole("heading", { name: "Oʻquvchilar" }).first()).toBeVisible();

      // Interfeys yangi yozuvda qidiradi: bazadagi eski yozuvli ism topiladi va AYNAN ko'rinadi
      await search.fill(`${TAG}Gʻulom Qoʻchqorov`);
      await expect(page.getByText(FULL).first()).toBeVisible();
      await page.screenshot({ path: `e2e/.results/uz/panel-${width}-oquvchilar.png`, fullPage: true });
      await expectNewSpelling(page, `/students ${width}`);

      for (const q of [`${TAG}g'ulom qo'chqorov`, `${TAG}G‘ulom`, "qoʻchqorov"]) {
        await search.fill(q);
        await expect(page.getByText(FULL).first(), q).toBeVisible();
      }
      await search.fill(`${TAG}Gʻulom Karimov`);
      await expect(page.getByText(FULL)).toHaveCount(0);

      for (const route of ["", "/attendance", "/payments", "/essays", "/external", "/tests", "/staff", `/students/${studentId}`]) {
        await page.goto(ADMIN + route);
        await page.waitForLoadState("networkidle").catch(() => {});
        await page.waitForTimeout(300);
        await expectNewSpelling(page, `${route || "/"} ${width}`);
        if (route === "" || route === "/payments")
          await page.screenshot({ path: `e2e/.results/uz/panel-${width}${route.replace("/", "-") || "-bosh"}.png`, fullPage: true });
      }
      // Karta sarlavhasida ism bazadagidek (to'g'ri apostrof bilan) turibdi
      await expect(page.getByText(FULL).first()).toBeVisible();
      await ctx.close();
    });
  }

  test("ilova 390px: o'quvchi ekranlari yangi yozuvda", async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, extraHTTPHeaders: IP });
    const page = await ctx.newPage();
    const user = { id: newTgId(), first_name: "Yozuv" };
    for (const route of ["/", "/essays", "/essays/new", "/lessons", "/profile", "/subscribe", "/parents", "/settings"]) {
      await openAsTelegram(page, user, route);
      await page.waitForLoadState("networkidle").catch(() => {});
      await page.waitForTimeout(300);
      await expectNewSpelling(page, `ilova ${route}`);
      if (["/", "/essays/new", "/profile"].includes(route))
        await page.screenshot({ path: `e2e/.results/uz/ilova-390${route.replace(/\//g, "-")}.png`, fullPage: true });
    }
    // Hech bo'lmaganda bitta ekranda yangi belgi bor (test bo'sh sahifani "to'g'ri" deb o'tkazmasin)
    await openAsTelegram(page, user, "/profile");
    await expect(page.locator("body")).toContainText(/[oOgG]\u02BB/);
    await ctx.close();
  });
});
