import { expect, test, type Page } from "@playwright/test";
import type { ChatMessageView } from "@onatili/shared";
import { overflowX, shot, signUpStudent } from "./app";
import { newParent, prisma } from "./parent";
import { openAsTelegram } from "./telegram";

// «Ustozga yozish» (maket ilova-13): o'quvchi va ota-ona uchun bitta sahifa. Birinchi xabar haqiqiy API bilan;
// uzun suhbat va rasm testda beriladi. Oxirgi xabar doim yozish joyining tepasida ko'rinib turishi kerak.

test.afterAll(() => prisma.$disconnect());
const quiet = (page: Page) => page.unrouteAll({ behavior: "ignoreErrors" });
test.afterEach(({ page }) => quiet(page));

const field = (page: Page) => page.getByLabel("Xabar", { exact: true });
const bubbles = (page: Page) => page.getByTestId("chat-bubble");

const LINES = [
  "Ustoz, ertangi darsga qaysi mavzuni takrorlab kelamiz?",
  "Punktuatsiya: kirish soʻzlar va undalmalar. 5 ta gap ham yozib keling.",
  "Rahmat, tushundim!",
];
/** 30 ta xabar, kecha va bugun; oxirgisi ustoz yuborgan rasm */
const LONG: ChatMessageView[] = Array.from({ length: 30 }, (_, i) => {
  const mine = i % 3 !== 1;
  return {
    id: `m${i}`,
    direction: mine && i < 29 ? "IN" : "OUT",
    text: i === 29 ? "Mana shu qoidani koʻchirib oling" : (LINES[i % 3] ?? ""),
    mediaKind: i === 29 ? "photo" : null,
    authorName: mine && i < 29 ? null : "Ustoz",
    via: mine ? "app" : "admin",
    problem: false,
    createdAt: new Date(Date.now() - (30 - i) * 3600_000).toISOString(),
  };
});
const PHOTO = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="600"><rect width="900" height="600" fill="#c9b27c"/></svg>`;

async function withLongChat(page: Page) {
  await page.route("**/api/me/chat", (route) => route.fulfill({ json: { teacher: "Ustoz", messages: LONG } }));
  // Rasm sekin internetdagidek kech keladi: sahifa balandligi keyin o'zgaradi
  await page.route("**/api/me/chat/media/*", async (route) => {
    await new Promise((r) => setTimeout(r, 700));
    await route.fulfill({ contentType: "image/svg+xml", body: PHOTO });
  });
}

/** Oxirgi xabar bilan yozish joyi orasi: manfiy bo'lsa, xabar uning ostida qolgan */
const gapToComposer = (page: Page) =>
  page.evaluate(() => {
    const last = [...document.querySelectorAll('[data-testid="chat-bubble"]')].at(-1);
    const form = document.querySelector("form");
    if (!last || !form) return -1;
    const gap = form.getBoundingClientRect().top - last.getBoundingClientRect().bottom;
    // Yozish joyining o'zi ham ekranda
    return form.getBoundingClientRect().bottom <= window.innerHeight ? gap : -1;
  });
async function expectLastVisible(page: Page, when: string) {
  await expect.poll(() => gapToComposer(page), { message: when }).toBeGreaterThanOrEqual(0);
  expect(await gapToComposer(page), when).toBeLessThan(60);
}

test("haqiqiy API: o'quvchi birinchi marta — o'ziga mos matn, tayyor boshlanish, xabar yuboriladi", async ({ page }) => {
  await signUpStudent(page, "Savolchi", "/chat");
  const chat = page.getByTestId("chat-page");
  await expect(chat).toContainText("Darsga oid savolingizni shu yerga yozing");
  await expect(chat).not.toContainText("farzand");
  await expect(page.getByRole("button", { name: "Yuborish" })).toBeDisabled();
  await chat.getByRole("radio", { name: "Toʻlov haqida" }).click();
  await expect(field(page)).toBeFocused();
  await expect(field(page)).toHaveValue("Toʻlov haqida: ");
  await field(page).pressSequentially("qachon toʻlayman?");
  await page.getByRole("button", { name: "Yuborish" }).click();
  await expect(bubbles(page)).toHaveText([/^Toʻlov haqida: qachon toʻlayman\?\d\d:\d\d$/]);
  await expect(field(page)).toHaveValue("");
  await expect(chat.getByRole("radio")).toHaveCount(0);
  await expectLastVisible(page, "bitta xabar yozish joyi tepasida");
});

test("haqiqiy API: ota-ona birinchi marta — farzandi haqida", async ({ page }) => {
  await openAsTelegram(page, await newParent(), "/chat");
  await expect(page.getByTestId("chat-page")).toContainText("Dars, toʻlov yoki farzandingiz haqida yozing");
  await page.getByRole("radio", { name: "Darsga kela olmaydi" }).click();
  await expect(field(page)).toHaveValue("Farzandim bugun darsga kela olmaydi, ");
});

test("yuklab bo'lmasa: tushunarli xabar; yuborilmasa: yozilgan matn yo'qolmaydi", async ({ page }) => {
  let down = true;
  await page.route("**/api/me/chat", (route) =>
    down || route.request().method() === "POST" ? route.fulfill({ status: 503, json: { message: "Hozir yuborib boʻlmadi" } }) : route.continue(),
  );
  await signUpStudent(page, "Uzilish", "/chat");
  await expect(page.getByRole("alert")).toContainText("Yuklab boʻlmadi", { timeout: 15_000 });
  down = false;
  await page.getByRole("button", { name: "Qayta urinish" }).click();
  await field(page).fill("Assalomu alaykum");
  await page.getByRole("button", { name: "Yuborish" }).click();
  await expect(page.getByRole("alert")).toContainText("Hozir yuborib boʻlmadi");
  await expect(field(page)).toHaveValue("Assalomu alaykum");
});

for (const [width, height, keyboard] of [
  [320, 568, 310],
  [390, 844, 460],
] as const) {
  test(`${width}px: uzun suhbat, kech kelgan rasm, klaviatura va uzun matnda oxirgi xabar ko'rinadi`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await withLongChat(page);
    await signUpStudent(page, "Suhbat", "/chat");
    await expect(bubbles(page)).toHaveCount(30);
    await expect(bubbles(page).last().getByRole("img")).toBeVisible();
    await expect
      .poll(() =>
        bubbles(page)
          .last()
          .locator("img")
          .evaluate((el) => (el as HTMLImageElement).naturalWidth),
      )
      .toBeGreaterThan(0);
    await expectLastVisible(page, "ochilganda, rasm yuklangach");
    expect(await overflowX(page)).toBeLessThanOrEqual(0);
    await shot(page, "suhbat", `${width}`);

    await field(page).focus();
    await page.setViewportSize({ width, height: keyboard });
    await expectLastVisible(page, "klaviatura ochilganda");
    const one = (await field(page).boundingBox())?.height ?? 0;
    // Enter bosilmagan uzun matn: joy o'sadi, 5 qatordan keyin ichida suriladi
    await field(page).fill("Ustoz, uyga berilgan mashqning uchinchi topshirigʻini tushunmadim, qaysi qoidadan foydalanaman?");
    const grown = (await field(page).boundingBox())?.height ?? 0;
    expect(grown).toBeGreaterThan(one + 20);
    expect(await field(page).evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
    await expectLastVisible(page, "yozish joyi o'sganda");
    // Telefon burilib, eni torayganda ham matn kesilmaydi
    await page.setViewportSize({ width: width * 2, height: keyboard });
    await expect.poll(async () => (await field(page).boundingBox())?.height).toBeLessThan(grown);
    await page.setViewportSize({ width, height: keyboard });
    await expect.poll(() => field(page).evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
    await field(page).fill("Juda uzun xabar. ".repeat(60));
    expect((await field(page).boundingBox())?.height).toBeLessThanOrEqual(141);

    // Eski xabarni o'qiyotgan odam joyidan qo'zg'atilmaydi
    await field(page).fill("");
    await page.evaluate(() => window.scrollTo(0, 200));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(200);
    await page.waitForTimeout(150);
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => window.scrollY)).toBe(200);
  });
}
