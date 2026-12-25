import { expect, test, type Page } from "@playwright/test";
import type { EssayConfig, EssayModeName } from "@onatili/shared";
import { overflowX, signUpStudent } from "./app";
import { essay, mockEssays, path, samplePng } from "./essay-mocks";

// «Kim tekshirsin?»: ustoz (pullik) birinchi, telefonda yozilgan esse uchun varaq rasmi, qoralama almashishi.

test.use({
  launchOptions: {
    ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
  },
  permissions: ["camera"],
});

const TOPIC = "Kitob — bilim manbai";
const TEXT = "soʻz ".repeat(40).trim();
const teacher = (page: Page) => page.getByRole("radio", { name: /^Ustoz tekshiradi/ });
const ai = (page: Page) => page.getByRole("radio", { name: /^AI tekshiradi/ });
const next = (page: Page) => page.getByRole("button", { name: "Davom etish" });

/** Esse serveri: har so'rov `calls`ga yoziladi. `failPages`: shuncha rasm yuklash internet uzilgandek yiqiladi */
async function essayServer(page: Page, o: { config?: Partial<EssayConfig>; failPages?: number } = {}) {
  await mockEssays(page, { config: { teacherPriceUzs: 10000, ...o.config }, list: [] });
  const calls: string[] = [];
  const bodies: { mode: EssayModeName; prompt: string; text: string | null }[] = [];
  let fail = o.failPages ?? 0;
  const view = (id: string, over = {}) => essay({ id, mode: bodies[Number(id.slice(1)) - 1].mode, prompt: TOPIC, status: "DRAFT", pages: 0, ...over });
  await page.route("**/api/essays", (r) => {
    if (r.request().method() !== "POST") return r.fallback();
    const b = r.request().postDataJSON() as (typeof bodies)[number];
    bodies.push(b);
    calls.push(`create ${b.mode}`);
    return r.fulfill({ json: view(`n${bodies.length}`, b.text ? { status: "AI_CHECKING", text: b.text } : {}) });
  });
  await page.route(/\/api\/essays\/n\d+(\/\w+)?(\?.*)?$/, (r) => {
    const [, id, action] = /essays\/(n\d+)(?:\/(\w+))?/.exec(r.request().url()) ?? [];
    const method = r.request().method();
    if (method === "DELETE") calls.push(`delete ${id}`);
    if (method === "DELETE") return r.fulfill({ json: { ok: true } });
    if (action === "pages" && fail-- > 0) return r.abort();
    if (action) calls.push(`${action} ${id}`);
    const isTeacher = bodies[Number(id.slice(1)) - 1].mode === "TEACHER";
    const sent = isTeacher ? { status: "AWAITING_PAYMENT" as const, priceUzs: 10000 } : { status: "AI_CHECKING" as const };
    return r.fulfill({ json: view(id, action === "pages" ? { pages: 1 } : sent) });
  });
  return { calls, bodies };
}

async function takePhoto(page: Page) {
  await page.getByRole("button", { name: "Suratga olish", exact: true }).click();
  await page.getByRole("button", { name: "Qabul qilish" }).click();
  await page.getByRole("button", { name: "Tayyor (1)" }).click();
  await expect(page.getByRole("img", { name: "1-varaq" })).toBeVisible();
}

/** Mavzu -> varaq rasmi -> «Kim tekshirsin?» */
async function toModeWithPhoto(page: Page) {
  await page.getByLabel("Esse mavzusi").fill(TOPIC);
  await page.getByRole("button", { name: "Varaqni suratga olish" }).click();
  await takePhoto(page);
  await next(page).click();
}

/** Mavzu -> telefonda yozilgan matn -> «Kim tekshirsin?» */
async function toModeWithText(page: Page) {
  await page.getByLabel("Esse mavzusi").fill(TOPIC);
  await page.getByRole("button", { name: "Matnni shu yerda yozish" }).click();
  await page.getByLabel("Esse matni").fill(TEXT);
  await next(page).click();
}

test("varaqqa yozilgan esse: ustoz tepada va tanlangan, narx sozlamadan, to'lov alohida qadamda", async ({ page }) => {
  const s = await essayServer(page);
  let paid = 0;
  await page.route("**/api/billing/payments?*", (r) => {
    paid++;
    return r.fulfill({ json: { id: "p1" } });
  });
  await signUpStudent(page, "Dilnoza", "/esse/yangi");
  await toModeWithPhoto(page);
  await expect(page.getByRole("radio")).toHaveText([/^Ustoz tekshiradi/, /^AI tekshiradi/]);
  await expect(teacher(page)).toHaveAttribute("aria-checked", "true");
  for (const t of [/10\s000\ssoʻm/, "Aniq baho", "Xatolaringiz varaqda belgilanadi", "Ovozli izoh", "1–2 kunda tayyor"])
    await expect(teacher(page)).toContainText(t);
  await expect(teacher(page)).not.toContainText("rasmi kerak");
  await expect(ai(page)).toContainText("Taxminiy ball, 1 daqiqada. Bugun yana 2 ta.");
  await expect(page.getByText("yuborish shart emas")).toHaveCount(0);
  await ai(page).click();
  await expect(page.getByRole("button", { name: "AIʼga yuborish" })).toBeVisible();
  await teacher(page).click();
  await page.getByRole("button", { name: /^Ustozga yuborish, 10\s000\ssoʻm$/ }).click();
  await expect.poll(() => path(page)).toBe("/esse/n1");
  await expect(page.getByText(/Kartaga 10\s000\ssoʻm oʻtkazing/)).toBeVisible();
  expect(s.calls.slice(0, 3)).toEqual(["create TEACHER", "pages n1", "finish n1"]);
  expect(paid).toBe(0);
});

test("telefonda yozilgan: «Ustoz» varaq rasmiga o'tadi, rasmdan keyin ustoz tanlangan holda qaytadi", async ({ page }) => {
  const s = await essayServer(page);
  await signUpStudent(page, "Dilnoza", "/esse/yangi");
  await toModeWithText(page);
  await expect(ai(page)).toHaveAttribute("aria-checked", "true");
  await expect(teacher(page)).toContainText("Qoʻlyozma varaq rasmi kerak");
  await teacher(page).click();
  await takePhoto(page);
  await expect(page.getByRole("img", { name: "3 qadamdan 2-qadam" })).toBeVisible();
  await next(page).click();
  await expect(teacher(page)).toHaveAttribute("aria-checked", "true");
  await expect(teacher(page)).not.toContainText("rasmi kerak");
  await page.getByRole("button", { name: /^Ustozga yuborish, 10/ }).click();
  await expect.poll(() => path(page)).toBe("/esse/n1");
  expect(s.bodies).toEqual([{ mode: "TEACHER", prompt: TOPIC, text: null }]);
  expect(s.calls).toContain("pages n1");
});

test("telefonda yozilgan: rasm olmay AIga qaytadi, matn va mavzu joyida", async ({ page }) => {
  const s = await essayServer(page);
  await signUpStudent(page, "Dilnoza", "/esse/yangi");
  await toModeWithText(page);
  await teacher(page).click();
  await takePhoto(page);
  await page.getByRole("button", { name: "Rasm olmayman, AI tekshirsin" }).click();
  await expect(ai(page)).toHaveAttribute("aria-checked", "true");
  // Rasm ham saqlangan: ustoz endi darhol tanlanadi, AIga qaytsa ham bo'ladi
  await teacher(page).click();
  await expect(teacher(page)).toHaveAttribute("aria-checked", "true");
  await ai(page).click();
  await page.getByRole("button", { name: "AIʼga yuborish" }).click();
  await expect.poll(() => path(page)).toBe("/esse/n1");
  expect(s.bodies).toEqual([{ mode: "AI", prompt: TOPIC, text: TEXT }]);
  expect(s.calls.filter((c) => c.startsWith("pages"))).toEqual([]);
});

test("telefonda yozilgan, AI limiti tugagan: asosiy tugma varaq rasmiga olib boradi", async ({ page }) => {
  await essayServer(page, { config: { aiUsedToday: 2 } });
  await signUpStudent(page, "Dilnoza", "/esse/yangi");
  await toModeWithText(page);
  await expect(ai(page)).toBeDisabled();
  await page.getByRole("button", { name: "Varaqni suratga olish" }).click();
  await takePhoto(page);
  await expect(page.getByRole("button", { name: "Rasm olmayman, AI tekshirsin" })).toHaveCount(0);
  await next(page).click();
  await expect(teacher(page)).toHaveAttribute("aria-checked", "true");
});

for (const [from, to] of [
  ["TEACHER", "AI"],
  ["AI", "TEACHER"],
] as const) {
  test(`uzilgan yuborishdan keyin ${from} -> ${to}: eski qoralama o'chadi, bitta esse qoladi`, async ({ page }) => {
    const s = await essayServer(page, { failPages: 1 });
    await signUpStudent(page, "Dilnoza", "/esse/yangi");
    await toModeWithPhoto(page);
    const card = { AI: ai(page), TEACHER: teacher(page) };
    const send = { AI: page.getByRole("button", { name: "AIʼga yuborish" }), TEACHER: page.getByRole("button", { name: /^Ustozga yuborish, / }) };
    await card[from].click();
    await send[from].click();
    await expect(page.getByText(/^Yuborib boʻlmadi/)).toBeVisible();
    await card[to].click();
    await send[to].click();
    await expect.poll(() => path(page)).toBe("/esse/n2");
    expect(s.calls.slice(0, 5)).toEqual([`create ${from}`, "delete n1", `create ${to}`, "pages n2", "finish n2"]);
  });
}

test("uzilgan yuborish, tanlov o'zgarmagan: o'sha qoralama davom etadi", async ({ page }) => {
  const s = await essayServer(page, { failPages: 1 });
  await signUpStudent(page, "Dilnoza", "/esse/yangi");
  await toModeWithPhoto(page);
  const send = page.getByRole("button", { name: /^Ustozga yuborish, / });
  await send.click();
  await expect(page.getByText(/^Yuborib boʻlmadi/)).toBeVisible();
  await send.click();
  await expect.poll(() => path(page)).toBe("/esse/n1");
  expect(s.calls.slice(0, 3)).toEqual(["create TEACHER", "pages n1", "finish n1"]);
});

test("ustoz narxi yoqilmagan: AI birinchi va tanlangan, ustoz bosilmaydi; xodimga narxsiz", async ({ page, browser }) => {
  await essayServer(page, { config: { teacherPriceUzs: null } });
  await signUpStudent(page, "Dilnoza", "/esse/yangi");
  await toModeWithPhoto(page);
  await expect(page.getByRole("radio")).toHaveText([/^AI tekshiradi/, /^Ustoz tekshiradi/]);
  await expect(ai(page)).toHaveAttribute("aria-checked", "true");
  await expect(teacher(page)).toBeDisabled();
  await expect(teacher(page)).toContainText("Tez orada");

  const staff = await (await browser.newContext({ locale: "uz-UZ", permissions: ["camera"] })).newPage();
  await essayServer(staff, { config: { staffPreview: true } });
  await signUpStudent(staff, "Dilnoza", "/esse/yangi");
  await toModeWithPhoto(staff);
  await expect(teacher(staff)).toHaveAttribute("aria-checked", "true");
  await expect(staff.getByRole("button", { name: "Ustozga yuborish", exact: true })).toBeEnabled();
  await staff.context().close();
});

test("320 va 390 px, yorug' va tungi: hech narsa chetdan chiqmaydi", async ({ page }) => {
  await essayServer(page);
  await signUpStudent(page, "Dilnoza", "/esse/yangi");
  await page.getByLabel("Esse mavzusi").fill(TOPIC);
  await page.getByRole("button", { name: "Matnni shu yerda yozish" }).click();
  await page.getByRole("button", { name: "Varaqqa yozganman: rasmini yuklayman" }).click();
  await page.locator('input[type="file"]').setInputFiles({ name: "v.png", mimeType: "image/png", buffer: await samplePng(page) });
  await next(page).click();
  await expect(teacher(page)).toHaveAttribute("aria-checked", "true");
  for (const width of [320, 390])
    for (const dark of [false, true]) {
      await page.setViewportSize({ width, height: 700 });
      await page.evaluate((d) => (document.documentElement.dataset.scheme = d ? "dark" : "light"), dark);
      expect(await overflowX(page), `${width}`).toBeLessThanOrEqual(0);
      await page.screenshot({ path: `e2e/.results/kim/${width}-${dark ? "tungi" : "yorug"}.png` });
    }
});
