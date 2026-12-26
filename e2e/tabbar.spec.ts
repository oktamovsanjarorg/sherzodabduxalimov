import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { signUpStudent } from "./app";
import { goTo, openPanel, settle, TODAY } from "./panel";

// Suzuvchi pastki menyu (packages/ui BottomNav): panel, oʻquvchi ilovasi. Ota-ona ilovasi: parent-child.spec.ts.

mkdirSync("e2e/.results/tabbar", { recursive: true });
const nav = (page: Page) => page.getByRole("navigation", { name: "Asosiy menyu" }).filter({ visible: true });
/** 100 dan ortiq kechikkan toʻlov va yangi kirgan (Sanjarning telefonidagi holat) */
const MANY = { ...TODAY, todo: { ...TODAY.todo, overduePayments: { count: 131, maxDays: 55 }, newStudents: 113, parentRequests: 1 } };

/** Yozuvlar kesilmagan, bir-biriga tegmagan, son belgisi ikonkaning kamida yarmini ochiq qoldiradi */
function navProblems(page: Page): Promise<string[]> {
  return nav(page).evaluate((el) => {
    const out: string[] = [];
    const card = el.getBoundingClientRect();
    let prev = card.left;
    for (const b of el.querySelectorAll("button")) {
      const range = document.createRange();
      range.selectNodeContents(b.lastChild as Node);
      const text = range.getBoundingClientRect();
      if (text.left < prev || text.right > card.right) out.push(`«${b.lastChild?.textContent}» yozuvi sigʻmagan`);
      prev = text.right;
      const icon = b.querySelector("svg")?.getBoundingClientRect();
      const badge = b.querySelector("svg + span")?.getBoundingClientRect();
      if (!icon || !badge) continue;
      const over = Math.max(0, icon.right - badge.left) * Math.max(0, badge.bottom - icon.top);
      if (over > (icon.width * icon.height) / 5) out.push(`«${b.lastChild?.textContent}» belgisini son yopgan`);
      if (badge.right > card.right) out.push("son menyudan chiqib ketgan");
    }
    return out;
  });
}

for (const width of [320, 360, 390, 430]) {
  test(`${width}: katta sonlarda ham belgilar va yozuvlar koʻrinadi`, async ({ browser }) => {
    const page = await openPanel(browser, { width, height: width === 320 ? 640 : 844 });
    await page.route("**/api/admin/today", (r) => r.fulfill({ json: MANY }));
    await page.reload();
    await expect(nav(page).getByRole("button", { name: /Toʻlov/ })).toContainText("99+");
    await settle(page);
    expect(await navProblems(page)).toEqual([]);
    await page.screenshot({ path: `e2e/.results/tabbar/panel-${width}.png` });
    // «Kutayotgan ishlar»: aniq son, doiradan chiqmaydi
    for (const n of ["131", "114"]) {
      const bubble = page.getByRole("main").getByText(n, { exact: true });
      await expect(bubble).toBeVisible();
      expect(await bubble.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
    }
    await page.context().close();
  });
}

test("Telegram sahifani koʻrinadigan joydan baland ochsa ham (Samsung), menyu ostida 12 px qoladi", async ({ browser }) => {
  const page = await openPanel(browser, { width: 360, height: 780 });
  await settle(page);
  // Pastki chizigʻi yoʻq telefon; ekranning pastki 48 px i koʻrinmaydi
  await page.evaluate(() => {
    document.documentElement.style.setProperty("--tg-safe-area-inset-bottom", "0px");
    document.documentElement.style.setProperty("--tg-viewport-stable-height", "732px");
  });
  const box = await nav(page).boundingBox();
  expect(Math.round((box?.y ?? 0) + (box?.height ?? 0))).toBe(732 - 12);
  // Sahifa oxiri ham koʻrinadigan qismda, menyudan yuqorida tugaydi
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const last = await page
    .getByRole("main")
    .locator("section")
    .last()
    .evaluate((e) => e.getBoundingClientRect().bottom);
  expect(last).toBeLessThan(box?.y ?? 0);
  // Qotirilgan «Saqlash» ham shu hisobda
  await goTo(page, "/elonlar/yangi");
  const save = await page.getByRole("button", { name: "Qoralama" }).filter({ visible: true }).boundingBox();
  expect((save?.y ?? 0) + (save?.height ?? 0)).toBeLessThan(box?.y ?? 0);
  await page.context().close();
});

test("klaviatura ochilganda menyu yashirinadi, yopilganda qaytadi", async ({ browser }) => {
  const page = await openPanel(browser, { width: 390, height: 844 }, "/elonlar/yangi");
  await settle(page);
  await expect(nav(page)).toBeVisible();
  await page.getByPlaceholder("Masalan: Dekabr jadvali").focus();
  await page.setViewportSize({ width: 390, height: 500 });
  await expect(nav(page)).toHaveCount(0);
  // Qotirilgan tugmalar klaviatura ustiga tushadi
  const save = await page.getByRole("button", { name: "Qoralama" }).filter({ visible: true }).boundingBox();
  expect(500 - ((save?.y ?? 0) + (save?.height ?? 0))).toBeLessThan(30);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(nav(page)).toBeVisible();
  await page.context().close();
});

for (const scheme of ["light", "dark"] as const) {
  test(`oʻquvchi ilovasi, ${scheme}: menyu sigʻadi va chetdan ajralgan`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await signUpStudent(page, "Menyu");
    await page.evaluate((s) => (document.documentElement.dataset.scheme = s), scheme);
    for (const width of [320, 393]) {
      await page.setViewportSize({ width, height: width === 320 ? 640 : 852 });
      expect(await navProblems(page)).toEqual([]);
      const box = await nav(page).boundingBox();
      expect(box?.x).toBe(12);
      // Soya chizilgan: oq karta ustida menyu u bilan qoʻshilib ketmasin
      expect(await nav(page).evaluate((el) => getComputedStyle(el).boxShadow)).toContain(scheme === "light" ? "24px" : "26px");
      expect((width === 320 ? 640 : 852) - ((box?.y ?? 0) + (box?.height ?? 0))).toBe(12);
      await page.screenshot({ path: `e2e/.results/tabbar/ilova-${width}-${scheme}.png` });
    }
  });
}
