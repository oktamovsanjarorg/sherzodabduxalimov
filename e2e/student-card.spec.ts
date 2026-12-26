import type { StudentSummaryReply } from "@onatili/shared";
import { signInitData } from "@onatili/shared/server";
import { type Browser, type BrowserContextOptions, expect, type Page, type Request, test, webkit } from "@playwright/test";
import { E2E_OWNER } from "../playwright.config";
import { dropCard, seedCard } from "./student-card-seed";
import { newTgId } from "./telegram";

// Oʻquvchi kartasi (maket panel-9-v2, panel-10). Kirish va karta haqiqiy API bilan; faqat AI javobi testda beriladi
// (server tomoni: apps/api/test/student-summary.e2e.test.ts).

const API = "http://127.0.0.1:4100/api";
const ADMIN = "http://127.0.0.1:5181/admin";
const IP = { "x-real-ip": "10.8.9.10" };
const DAY = 86_400_000;

let session = "";
let full = "";
let empty = "";
let seeded: Awaited<ReturnType<typeof seedCard>>;

test.beforeAll(async () => {
  seeded = await seedCard();
  ({ full, empty } = seeded);
  const user = JSON.stringify({ id: newTgId(), first_name: "Ustoz", username: E2E_OWNER });
  const initData = signInitData({ auth_date: String(Math.floor(Date.now() / 1000)), user }, process.env.BOT_TOKEN ?? "");
  const res = await fetch(`${API}/auth/telegram`, {
    method: "POST",
    headers: { "content-type": "application/json", ...IP },
    body: JSON.stringify({ initData, admin: true }),
  });
  session = JSON.stringify({ ...(await res.json()), expiresAt: Date.now() + DAY });
});
test.afterAll(() => dropCard(seeded));

/** Boʻlim soʻrovlari tugasin: yuklanayotgan boʻlim oʻlchanib qolmasin (networkidle pushState'dan keyin kutmaydi) */
const pending = new WeakMap<Page, Set<Request>>();
const loaded = (page: Page) => expect.poll(() => pending.get(page)?.size ?? 0).toBe(0);

async function openCard(browser: Browser, width: number, path: string, more: BrowserContextOptions = {}): Promise<Page> {
  const height = width < 700 ? 844 : 900;
  const ctx = await browser.newContext({ locale: "uz-UZ", timezoneId: "Asia/Tashkent", viewport: { width, height }, extraHTTPHeaders: IP, ...more });
  const page = await ctx.newPage();
  const open = new Set<Request>();
  page.on("request", (r) => r.url().includes("/api/") && open.add(r));
  for (const done of ["requestfinished", "requestfailed"] as const) page.on(done as "requestfinished", (r) => open.delete(r));
  pending.set(page, open);
  await page.addInitScript(`sessionStorage.setItem("onatili-admin-session", ${JSON.stringify(session)});`);
  await page.route(/telegram\.org/, (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: "" }));
  await page.goto(`${ADMIN}${path}`);
  await expect(page.getByRole("radiogroup", { name: "Oʻquvchi boʻlimlari" })).toBeVisible({ timeout: 30_000 });
  await page.waitForLoadState("networkidle");
  return page;
}
const shot = (page: Page, name: string) => page.screenshot({ path: `e2e/.results/karta/${name}.png`, fullPage: true });
const row = (page: Page, name: string) => page.locator("main").getByRole("button", { name: new RegExp(`^${name}`) });
const section = (page: Page, name: string) => page.getByRole("radio", { name, exact: true });

/** html/body da overflow-x: clip bor, scrollWidth yetmaydi: har elementning cheti ekran bilan solishtiriladi */
const outside = (page: Page) =>
  page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    return [...document.querySelectorAll<HTMLElement>("main *")]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 1 && r.height > 1 && (r.right > vw + 0.5 || r.left < -0.5);
      })
      .map((el) => `${el.tagName} «${el.innerText?.slice(0, 40)}» ${Math.round(el.getBoundingClientRect().right)}/${vw}`)
      .slice(0, 5);
  });

/** Boʻlim va u ochilganini bildiradigan yozuv: oldingi boʻlim oʻlchanib qolmasin */
const PARTS = [
  ["", "AI xulosasi"],
  ["results", "Zaif boʻlimlar"],
  ["billing", "Toʻlovlar"],
  ["settings", "Bloklash"],
  ["attendance", "Davomat"],
  ["parents", "Botga ulangan ota-onalar"],
  ["activity", "Ilovadagi faolligi"],
] as const;

for (const engine of ["chromium", "webkit"] as const)
  test(`${engine}: 320 va 390 da hech narsa ekrandan chiqmaydi, foizlar koʻrinadi`, async ({ browser }) => {
    test.setTimeout(120_000);
    const b = engine === "webkit" ? await webkit.launch() : browser;
    for (const width of [320, 390])
      for (const id of [full, empty]) {
        const page = await openCard(b, width, `/oquvchilar/${id}`, { deviceScaleFactor: 2, hasTouch: true });
        for (const [part, heading] of PARTS) {
          await page.evaluate(
            (u) => {
              history.pushState({}, "", u);
              dispatchEvent(new PopStateEvent("popstate"));
            },
            `/admin/oquvchilar/${id}${part && `?tab=${part}`}`,
          );
          await expect(page.getByRole("heading", { level: 2, name: heading, exact: true })).toBeVisible();
          await loaded(page);
          if (part === "results" && id === full) await expect(page.getByText("51%").first()).toBeInViewport({ ratio: 1 });
          expect(await outside(page), `${width}px ${part}`).toEqual([]);
          await shot(page, `${engine}-${width}-${id === full ? "toliq" : "bosh"}${part && `-${part}`}`);
        }
        await page.context().close();
      }
    if (engine === "webkit") await b.close();
  });

test("Umumiy: qarz, qoʻngʻiroq, qatorlar; Davomat, Ota-ona, Faollik qatordan ochiladi va orqaga qaytadi", async ({ browser }) => {
  const page = await openCard(browser, 390, `/oquvchilar/${full}`);
  await expect(page.getByRole("radio")).toHaveText(["Umumiy", "Natijalar", "Toʻlov", "Sozlash"]);
  await expect(page.getByText(/350\s000\ssoʻm toʻlashi kerak/)).toBeVisible();
  await expect(page.getByText(/Toʻlov muddati \d+-\S+da tugagan/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Oʻquvchiga" })).toHaveAttribute("href", "tel:+998900001003");
  await expect(page.getByRole("link", { name: "Otasiga" })).toHaveAttribute("href", "tel:+998900002003");
  await expect(row(page, "Davomat")).toContainText("30 kunda 1 marta kelmagan");
  await expect(row(page, "Davomat")).toContainText("93%");
  await expect(row(page, "Oxirgi sinov")).toContainText("Milliy sinov 12");
  await expect(row(page, "Oxirgi sinov")).toContainText("50,7");
  await expect(row(page, "Ota-ona")).toContainText("Otasi ulangan, xabarlar boradi");

  for (const [name, tab, text] of [
    ["Davomat", "attendance", "Kelmadi"],
    ["Ota-ona", "parents", "Botga ulangan ota-onalar"],
    ["Ilovadagi faolligi", "activity", "Ilovani oxirgi ochgan"],
  ] as const) {
    await row(page, name).click();
    await expect(page).toHaveURL(new RegExp(`tab=${tab}`));
    await expect(page.getByText(text).first()).toBeVisible();
    await expect(section(page, "Umumiy")).toBeChecked();
    if (tab === "parents") await page.goBack();
    else await page.locator("main").getByRole("button", { name: "Umumiy", exact: true }).click();
    await expect(row(page, "Davomat")).toBeVisible();
  }
  await page.context().close();
});

test("eski havolalar: /students/:id?tab=… oʻz joyini ochadi", async ({ browser }) => {
  for (const [tab, text] of [
    ["attendance", "Kelmadi"],
    ["parents", "Botga ulangan ota-onalar"],
    ["activity", "Ilovani oxirgi ochgan"],
    ["billing", "Online obuna"],
    ["settings", "Bloklash"],
    ["results", "Sinovlar"],
  ] as const) {
    const page = await openCard(browser, 390, `/students/${full}?tab=${tab}`);
    await expect(page.getByText(text).first()).toBeVisible();
    await page.context().close();
  }
});

test("Natijalar: Sinovlar, Zaif boʻlimlar, Esselar, Ilovada shu tartibda", async ({ browser }) => {
  const page = await openCard(browser, 390, `/oquvchilar/${full}?tab=results`);
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(["Sinovlar", "Zaif boʻlimlar", "Esselar", "Ilovada"]);
  await expect(page.getByText("Milliy sinov 9")).toBeVisible();
  await expect(page.getByText("23 / 45")).toBeVisible();
  await expect(page.getByText(/24 kishidan 18-oʻrin/)).toBeVisible();
  await expect(page.getByText("Hali birorta esse yozmagan")).toHaveCount(0);
  await expect(page.getByRole("progressbar", { name: "Matn bilan ishlash" })).toHaveAttribute("aria-valuenow", "40");
  await expect(page.getByText("Baholanmagan")).toBeVisible();
  await expect(page.getByText("Hali dars koʻrmagan va test ishlamagan")).toBeVisible();
  await expect(page.locator("main")).not.toContainText(/mock|offline|import|skaner/i);
  await page.getByRole("button", { name: /Vatan ostonadan/ }).click();
  await expect(page).toHaveURL(/baholash\/ish\/essay\//);
  await page.context().close();
});

test("Sozlash: hamma amal joyida, ism shu yerda tahrirlanadi", async ({ browser }) => {
  const page = await openCard(browser, 390, `/oquvchilar/${full}?tab=settings`);
  // Guruhlar roʻyxati sahifadan keyin kelsa ham tanlov «Guruhsiz»ga tushib qolmaydi
  await page.route("**/api/admin/groups", async (r) => {
    const res = await r.fetch();
    const groups = (await res.json()) as { id: string; name: string }[];
    await new Promise((d) => setTimeout(d, 700));
    await r.fulfill({ response: res, json: [...groups, { ...groups[0], id: "kech-kelgan", name: "Kech kelgan guruh" }] });
  });
  await page.reload();
  for (const h of ["Maʼlumotlar", "Guruh va boshlagan sana", "Ilovaga kirish", "Bloklash", "Oʻchirish"])
    await expect(page.getByRole("heading", { name: h, exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ikkinchi Telegram hisobini qoʻshish" })).toBeVisible();
  await expect(page.getByLabel("Guruh", { exact: true }).locator("option:checked")).toHaveText("Du-Chor-Ju 9:00");
  await expect(page.getByLabel("Guruh", { exact: true }).locator("option", { hasText: "Kech kelgan" })).toBeAttached();
  await expect(page.getByLabel("Guruh", { exact: true }).locator("option:checked")).toHaveText("Du-Chor-Ju 9:00");
  await page.getByRole("button", { name: "Tahrirlash" }).click();
  await page.getByLabel("Maktab").fill("14-maktab, 10-sinf");
  await page.getByRole("button", { name: "Saqlash" }).click();
  await expect(page.locator("header", { hasText: "Sardor" })).toContainText("14-maktab, 10-sinf");
  await page.context().close();
});

const REPLY: StudentSummaryReply = {
  summary: {
    lines: ["Natijasi tushgan: 80% edi, oxirgi sinovda 51%.", "Eng koʻp xatosi matn bilan ishlashda, shundan boshlang."],
    createdAt: new Date().toISOString(),
  },
  enough: true,
  outdated: false,
  unchanged: false,
};

test("AI xulosasi: bosilganda bitta soʻrov, xatoda qayta urinish, Yangilash", async ({ browser }) => {
  const page = await openCard(browser, 390, `/oquvchilar/${full}`);
  // Test muhitida AI ulanmagan: haqiqiy server xabari
  await page.getByRole("button", { name: "Xulosa soʻrash" }).click();
  await expect(page.getByRole("alert")).toContainText("AI hozircha ulanmagan");
  await shot(page, "390-ai-xato");

  let asked = 0;
  await page.route("**/summary", async (r) => {
    if (r.request().method() !== "POST") return r.fallback();
    asked++;
    await new Promise((d) => setTimeout(d, 500));
    await r.fulfill({ json: { ...REPLY, unchanged: asked > 1 } });
  });
  await page.getByRole("button", { name: "Qayta urinish" }).dblclick();
  await expect(page.getByText("Natijalar oʻqilmoqda…")).toBeDisabled();
  await expect(page.getByText(REPLY.summary?.lines[0] ?? "")).toBeVisible();
  expect(asked).toBe(1);
  await expect(page.getByText(/^Bugun, \d\d:\d\d$/)).toBeVisible();
  await page.getByRole("button", { name: "Yangilash" }).click();
  await expect(page.getByText("Yangi natija yoʻq, xulosa oʻzgarmadi")).toBeVisible();
  await page.context().close();
});

test("natija kam: tugma yoʻq, sababi yozilgan", async ({ browser }) => {
  const page = await openCard(browser, 390, `/oquvchilar/${empty}`);
  await expect(page.getByText("Hali xulosa uchun natija kam")).toBeVisible();
  await expect(page.getByRole("button", { name: "Xulosa soʻrash" })).toHaveCount(0);
  await expect(page.getByText(/toʻlashi kerak/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Ota-ona raqami" })).toBeVisible();
  await page.context().close();
});

test("1440 va tungi rejim: ikki ustun, oʻqiladi", async ({ browser }) => {
  for (const colorScheme of ["light", "dark"] as const) {
    const page = await openCard(browser, 1440, `/oquvchilar/${full}`, { colorScheme });
    await page.route("**/summary", (r) => r.fulfill({ json: REPLY }));
    await page.getByRole("button", { name: "Xulosa soʻrash" }).click();
    await expect(page.getByRole("button", { name: "Yangilash" })).toBeVisible();
    expect(await outside(page)).toEqual([]);
    await shot(page, `1440-${colorScheme}`);
    await section(page, "Natijalar").click();
    await expect(page.getByRole("progressbar").first()).toBeVisible();
    await shot(page, `1440-${colorScheme}-results`);
    await page.context().close();
  }
});
