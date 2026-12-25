import { expect, test, type Locator } from "@playwright/test";
import { overflowX } from "./app";
import { openPanel, QUEUE, settle } from "./panel";

// Tasdiqlangan koʻrinish: «Bugun» (soat bir marta, darslar tavsiyadan yuqorida, tavsiya bitta qator)
// va «Baholash» (sonlar oʻrniga bitta qator, «yoʻq» yozilmaydi, varaq yuklash roʻyxatdan yuqorida).

const SIZES = [
  { width: 320, height: 640 },
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
];
const box = async (l: Locator) => (await l.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };
const card = (page: Parameters<typeof settle>[0], title: string) => page.locator("section", { has: page.getByRole("heading", { name: title, exact: true }) });

for (const size of SIZES) {
  const phone = size.width < 768;

  test(`${size.width}: Bugun`, async ({ browser }) => {
    const page = await openPanel(browser, size);
    await expect(page.getByText("Du-Chor-Ju 9:00, 8 oʻquvchi")).toBeVisible({ timeout: 30_000 });
    await settle(page);
    await expect(page.getByText("9:00 9:00")).toHaveCount(0);
    // Nomida soat yoʻq guruhga jadvaldagi vaqt qoʻshiladi
    await expect(page.getByText("Kechki guruh 18:00")).toBeVisible();

    // Tepada aytilgan toʻlov va chek tavsiyada yoʻq, gʻoya ham; har tavsiya bitta qator
    const advice = card(page, "Yordamchi tavsiyasi");
    await expect(advice.getByRole("listitem")).toHaveText([/Ota-onasi ulanmagan: 20 oʻquvchi/, /Boshlagan sanasi yoʻq: 1 oʻquvchi/]);
    await expect(page.getByText("cheki tasdiq")).toHaveCount(0);
    if (size.width >= 360) for (const row of await advice.getByRole("listitem").all()) expect((await box(row)).height).toBeLessThanOrEqual(64);

    const [todo, lessons, tips] = [await box(card(page, "Kutayotgan ishlar")), await box(card(page, "Bugungi darslar")), await box(advice)];
    if (phone) {
      expect(lessons.y).toBeGreaterThan(todo.y + todo.height);
      expect(tips.y).toBeGreaterThan(lessons.y + lessons.height);
    } else {
      expect(lessons.x).toBeGreaterThan(todo.x + todo.width);
      expect(tips.x).toBe(todo.x);
      // Chap ustunda oraliq ochilib qolmaydi
      expect(tips.y - (todo.y + todo.height)).toBeLessThanOrEqual(17);
    }
    expect(await overflowX(page)).toBeLessThanOrEqual(0);

    // Toʻliq matn va yashirish «Hammasi» ichida
    await page.getByRole("link", { name: "Hammasi" }).click();
    await expect(page).toHaveURL(/\/admin\/maslahat/);
    await expect(page.getByText("2 ta toʻlov cheki tasdiq kutmoqda")).toBeVisible();
    await expect(page.getByRole("button", { name: /^Yashirish: 20 oʻquvchida/ })).toBeVisible();
    await page.context().close();
  });

  test(`${size.width}: Baholash`, async ({ browser }) => {
    const page = await openPanel(browser, size, "/baholash");
    await expect(page.getByText("Bugun baholandi: 3 ta")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("17 ta esse", { exact: true })).toBeVisible();
    await settle(page);
    await expect(page.getByText("Jami esse")).toHaveCount(0);
    await expect(page.getByText("Bitta ishga")).toHaveCount(0);

    const table = page.getByRole("table", { name: "Baholash navbati" });
    await expect(table.getByText(/^(yoʻq|boʻsh)$/)).toHaveCount(0);
    // AI taklifi bor ish avvalgidek
    await expect(table.getByText("17,5/24")).toHaveCount(1);
    await expect(table.getByText("AI oʻqiy olmadi")).toHaveCount(1);
    if (phone) await expect(table.getByText("Vatan ostonadan boshlanadi").first()).toBeVisible();

    const sources = card(page, "Varaq yuklash va eʼlon");
    await expect(sources.getByText("10 ta baholanmagan, 14 ta oʻquvchida varaq yoʻq")).toBeVisible();
    const title = sources.getByText("Milliy sinov 12", { exact: true });
    expect(await title.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
    const s = await box(sources);
    expect((await box(table)).y).toBeGreaterThan(s.y + s.height);
    expect(await overflowX(page)).toBeLessThanOrEqual(0);

    // Oʻrtacha vaqt endi Statistikada
    await page.getByRole("radio", { name: "Statistika" }).click();
    await expect(page.getByText("4:05")).toBeVisible();
    await page.context().close();
  });
}

test("390: manba koʻp boʻlsa uchtasi chiqadi, qolgani «Yana» bilan; uzun nom kesilmaydi", async ({ browser }) => {
  const page = await openPanel(browser, { width: 390, height: 844 });
  const first = QUEUE.sources[0];
  const long = "Milliy sertifikat sinovi, dekabr oyining toʻrtinchi haftasi, ikkinchi guruh uchun";
  const sources = Array.from({ length: 5 }, (_, i) => ({ ...first, id: `t${i}`, title: i ? `Sinov ${i}` : long }));
  await page.route("**/api/admin/grading-queue", (r) => r.fulfill({ json: { ...QUEUE, sources } }));
  await page.goto(`${page.url().replace(/\/$/, "")}/baholash`);
  const block = card(page, "Varaq yuklash va eʼlon");
  await expect(block.getByRole("listitem")).toHaveCount(3, { timeout: 30_000 });
  expect(await block.getByText(long).evaluate((e) => e.scrollWidth <= e.clientWidth && getComputedStyle(e).textOverflow !== "ellipsis")).toBe(true);
  await block.getByRole("button", { name: "Yana 2 ta" }).click();
  await expect(block.getByRole("listitem")).toHaveCount(5);
  await page.context().close();
});

test("390: Guruh essesi — takror izoh yoʻq, sarlavhada «varaq»", async ({ browser }) => {
  const page = await openPanel(browser, { width: 390, height: 844 }, "/baholash/guruh");
  await expect(page.getByRole("button", { name: "Yangi guruh essesi" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/varagʻini suratga oling/)).toHaveCount(1);
  await expect(page.getByText(/varoq|varogʻ/i)).toHaveCount(0);
  await page.context().close();
});
