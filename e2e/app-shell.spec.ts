import { expect, test, type Page } from "@playwright/test";
import { APP_SIZES, overflowX, shot, signUpStudent, sizedPage } from "./app";
import { openAsTelegram } from "./telegram";

// R-04a: o'quvchi ilovasining karkasi. Yangi tablar (Bugun, Esse, Natijalar, Profil), "Mashq" faqat kontent bo'lsa,
// va eski manzillar (bot yuborgan tugmalar) yangi ekranga yo'naltiriladi.

const nav = (page: Page) => page.getByRole("navigation", { name: "Asosiy menyu" });
const tab = (page: Page, name: string) => nav(page).getByRole("button", { name, exact: true });
const path = (page: Page) => new URL(page.url()).pathname;

/** GET /me/today javobida nashr qilingan dars bor yoki yo'qligini belgilaydi (bazadagi kontentga bog'lanmasdan: seed dars qo'shadi) */
async function withLessons(page: Page, hasLessons = true) {
  await page.route("**/api/me/today", async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, json: { ...(await res.json()), hasLessons } });
  });
}

test("pastki menyu: Bugun, Esse, Natijalar, Profil; Mashq kontent chiqquncha yashirin", async ({ page }) => {
  await withLessons(page, false);
  await signUpStudent(page, "Karkas");
  await expect(nav(page).getByRole("button")).toHaveText(["Bugun", "Esse", "Natijalar", "Profil"]);
  await expect(tab(page, "Bugun")).toHaveAttribute("aria-current", "page");

  await tab(page, "Esse").click();
  await expect.poll(() => path(page)).toBe("/esse");
  await expect(tab(page, "Esse")).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("button", { name: "Esse yuborish" })).toBeVisible();

  await tab(page, "Natijalar").click();
  await expect.poll(() => path(page)).toBe("/natijalar");
  const section = page.getByRole("radiogroup", { name: "Natijalar boʻlimi" });
  await expect(section.getByRole("radio", { name: "Testlar" })).toBeChecked();
  await section.getByRole("radio", { name: "Davomat" }).click();
  await expect.poll(() => path(page)).toBe("/natijalar/davomat");
  // Ichki bo'limda ham "Natijalar" tabi tanlangan
  await expect(tab(page, "Natijalar")).toHaveAttribute("aria-current", "page");

  await tab(page, "Profil").click();
  await expect.poll(() => path(page)).toBe("/profil");
  await expect(page.getByTestId("student-profile")).toBeVisible();

  await tab(page, "Bugun").click();
  await expect.poll(() => path(page)).toBe("/");
});

test("nashr qilingan dars yoki test bo'lsa, Mashq tabi chiqadi", async ({ page }) => {
  await withLessons(page);
  await signUpStudent(page, "Darsli");
  await expect(nav(page).getByRole("button")).toHaveText(["Bugun", "Esse", "Natijalar", "Mashq", "Profil"]);
  await tab(page, "Mashq").click();
  // Ichidagi boʻlimlar: practice.spec.ts
  await expect.poll(() => path(page)).toMatch(/^\/mashq/);
  await expect(page.getByRole("heading", { name: "Mashq", exact: true })).toBeVisible();
});

test("eski manzillar yangi ekranga yo'naltiriladi: parametr va so'rov qatori saqlanadi", async ({ page }) => {
  const user = await signUpStudent(page, "Eski");
  const cases: [from: string, to: string][] = [
    ["/essays", "/esse"],
    ["/essays?tab=ai", "/esse?tab=ai"],
    ["/essays/new", "/esse/yangi"],
    ["/essays/clxoldessay1", "/esse/clxoldessay1"],
    ["/external/clxoldtest1", "/sinov/clxoldtest1"],
    ["/external/clxoldtest1?tab=essay", "/sinov/clxoldtest1?tab=essay"],
    ["/stats", "/natijalar"],
    ["/my-attendance", "/natijalar/davomat"],
    ["/profile", "/profil"],
    ["/settings", "/profil"],
    ["/yoq-manzil", "/"],
  ];
  const where = () => new URL(page.url()).pathname + new URL(page.url()).search;
  for (const [from, to] of cases) {
    // Ilova ichidagi o'tish (ochiq qolgan eski ilova, eski havola)
    await page.evaluate((url) => {
      history.pushState(null, "", url);
      dispatchEvent(new PopStateEvent("popstate"));
    }, from);
    await expect.poll(where, { message: from }).toBe(to);
  }
  // Botdagi tugma ilovani to'g'ridan-to'g'ri shu manzilda ochadi (kirishdan keyin ham manzil yo'qolmaydi)
  for (const [from, to] of [
    ["/essays/clxoldessay1", "/esse/clxoldessay1"],
    ["/external/clxoldtest1?tab=essay", "/sinov/clxoldtest1?tab=essay"],
  ]) {
    await openAsTelegram(page, user, from);
    await expect.poll(where, { message: from }).toBe(to);
  }
  // Yo'naltirish tarixda eski manzilni qoldirmaydi: "orqaga" eski manzilga qaytib, yana oldinga otmaydi
  await openAsTelegram(page, user, "/");
  await nav(page).waitFor();
  await page.evaluate(() => {
    history.pushState(null, "", "/essays/clxoldessay1");
    dispatchEvent(new PopStateEvent("popstate"));
  });
  await expect.poll(() => path(page)).toBe("/esse/clxoldessay1");
  await page.goBack();
  await expect.poll(() => path(page)).toBe("/");
});

for (const size of APP_SIZES) {
  test(`karkas ${size.name}px: menyu pastda suzadi, hech narsa chetdan chiqmaydi`, async ({ browser }) => {
    const page = await sizedPage(browser, size);
    await withLessons(page);
    await signUpStudent(page, "Ekran");
    for (const [name, file] of [
      ["Esse", "esse"],
      ["Natijalar", "natijalar"],
      ["Mashq", "mashq"],
      ["Profil", "profil"],
      ["Bugun", "bugun"],
    ] as const) {
      await tab(page, name).click();
      await expect(tab(page, name)).toHaveAttribute("aria-current", "page");
      await page.waitForLoadState("networkidle");
      expect(await overflowX(page), name).toBeLessThanOrEqual(0);
      await shot(page, "r04a", `${file}-${size.name}`);
    }
    // Menyu ekran pastidan 12px yuqorida va bosiladigan joyi kamida 44px
    const box = await nav(page).boundingBox();
    expect(Math.round((box?.y ?? 0) + (box?.height ?? 0))).toBe(size.height - 12);
    for (const b of await nav(page).getByRole("button").all()) expect((await b.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    await page.context().close();
  });
}
