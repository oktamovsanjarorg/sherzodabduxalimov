import { expect, type Locator, type Page, test } from "@playwright/test";
import jsQR from "jsqr";
import { ADMIN, groupLink, sideScroll, STUDENT_LINK, studentsPage } from "./students-mock";

// Panel 7b: o'quvchi qo'shilgach va guruh uchun taklif havolasi, QR kodi bilan
const shot = (name: string) => `e2e/.results/mobile/taklif-${name}.png`;

/** Ekrandagi QR rasmini kamera kabi o'qiydi: skrinshot olinadi va piksellari dekod qilinadi */
async function scan(page: Page, box: Locator) {
  const png = (await box.getByRole("img", { name: /QR kodi/ }).screenshot()).toString("base64");
  const { data, width, height } = await page.evaluate(async (src) => {
    const img = new Image();
    img.src = `data:image/png;base64,${src}`;
    await img.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height });
    const g = canvas.getContext("2d");
    if (!g) throw new Error("canvas");
    g.drawImage(img, 0, 0);
    return { data: [...g.getImageData(0, 0, img.width, img.height).data], width: img.width, height: img.height };
  }, png);
  return jsQR(new Uint8ClampedArray(data), width, height)?.data;
}
const buttonsFit = (box: Locator) => box.locator("button").evaluateAll((all) => all.filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent));

for (const width of [320, 390, 1440])
  test(`${width}: o'quvchi qo'shilgach QR, nusxalash va yana qo'shish`, async ({ browser }) => {
    const { ctx, page, sent } = await studentsPage(browser, width);
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", { value: { writeText: async (t: string) => void ((window as { copied?: string }).copied = t) } });
    });
    await page.goto(`${ADMIN}/oquvchilar?group=g2`);
    await page.getByRole("button", { name: "Oʻquvchi qoʻshish" }).click({ timeout: 30_000 });
    const form = page.getByRole("dialog", { name: "Oʻquvchi qoʻshish" });
    await form.getByLabel("Ism", { exact: true }).fill("Aziz");
    await form.getByLabel("Familiya").fill("Karimov");
    await form.getByRole("button", { name: "Qoʻshish" }).click();

    const done = page.getByRole("dialog", { name: /Aziz Karimov qoʻshildi/ });
    await expect(done).toContainText("Du-Chor-Ju 14:00");
    expect(await scan(page, done)).toBe(STUDENT_LINK);
    expect(await buttonsFit(done)).toEqual([]);
    expect(await sideScroll(page)).toBe(0);
    await page.screenshot({ path: shot(`oquvchi-${width}`) });
    await done.getByRole("button", { name: "Nusxalash" }).click();
    await expect(done.getByRole("button", { name: "Nusxalandi" })).toBeVisible();
    expect(await page.evaluate(() => (window as { copied?: string }).copied)).toBe(STUDENT_LINK);

    await done.getByRole("button", { name: "Yana oʻquvchi qoʻshish" }).click();
    await expect(form.getByLabel("Ism", { exact: true })).toHaveValue("");
    await expect(form.getByLabel("Guruh")).toHaveValue("g2");
    expect(sent).toHaveLength(1);
    await ctx.close();
  });

for (const width of [320, 390, 1440])
  test(`${width}: guruhga taklif — yaratish, almashtirish, o'chirish`, async ({ browser }) => {
    const { ctx, page, sent } = await studentsPage(browser, width);
    await page.goto(`${ADMIN}/oquvchilar`);
    if (width < 1024) await page.getByRole("button", { name: "Yana amallar" }).click({ timeout: 30_000 });
    await page.getByRole("button", { name: /Guruhga taklif/ }).click({ timeout: 30_000 });
    // Guruh tanlanmagan: avval so'raladi
    await page
      .getByRole("dialog", { name: "Qaysi guruhga?" })
      .getByRole("button", { name: /Du-Chor-Ju 14:00/ })
      .click();
    const box = page.getByRole("dialog", { name: /Guruhga taklif/ });
    await box.getByRole("button", { name: "Havola yaratish" }).click();
    await expect(box).toContainText("Du-Chor-Ju 14:00, hamma uchun bitta havola");
    expect(await scan(page, box)).toBe(groupLink(1));
    await expect(box).toContainText("Oʻzi tasdiqlanadi, guruhga tushadi");
    expect(await buttonsFit(box)).toEqual([]);
    expect(await sideScroll(page)).toBe(0);
    await page.screenshot({ path: shot(`guruh-${width}`) });

    await box.getByRole("button", { name: "Havolani almashtirish" }).click();
    await page.getByRole("button", { name: "Ha, almashtirish" }).click();
    await expect(box.getByRole("img", { name: /QR kodi/ })).toBeVisible();
    expect(await scan(page, box)).toBe(groupLink(2));
    await box.getByRole("button", { name: "Havolani oʻchirish" }).click();
    await page.getByRole("button", { name: "Ha, oʻchirish" }).click();
    await expect(box.getByRole("button", { name: "Havola yaratish" })).toBeVisible();
    expect(sent.map((s) => `${s.method} ${s.path}`)).toEqual(["POST", "POST", "DELETE"].map((m) => `${m} /admin/groups/g2/invite`));
    await ctx.close();
  });

test("390: ko'rib chiqishda qaysi guruh havolasidan kelgani va shu guruh tayyor", async ({ browser }) => {
  const { ctx, page, sent } = await studentsPage(browser, 390);
  await page.goto(`${ADMIN}/oquvchilar/korib-chiqish`);
  const card = page.getByLabel("Aziza Toshmatova", { exact: true });
  await expect(card).toContainText("«Du-Chor-Ju 14:00» guruhi havolasidan kelgan", { timeout: 30_000 });
  await card.getByRole("button", { name: "Guruhga qoʻshish" }).click();
  const box = page.getByRole("dialog", { name: "Qaysi guruhga?" });
  await expect(box).toContainText("Boshqa guruh");
  await page.screenshot({ path: shot("korib-chiqish-390") });
  await box.getByRole("button", { name: "Du-Chor-Ju 14:00 guruhiga qoʻshish" }).click();
  await expect.poll(() => sent).toMatchObject([{ path: "/admin/students/n2/accept", body: { groupId: "g2" } }]);
  await ctx.close();
});
