import { expect, test } from "@playwright/test";
import { KIT_APPS, KIT_SIZES, openKit, overflowX, shot } from "./kit";

// R-01a: tokenlar va shriftlar packages/ui dan, ikkala ilovada bir xil. Eski ko'rinish o'zgarmaydi.

const bg = (sel: string) => `getComputedStyle(document.querySelector('${sel}')).backgroundColor`;

for (const { app, url } of KIT_APPS) {
  for (const size of KIT_SIZES) {
    test(`kit ${app} ${size.width}px: tokenlar, Onest va Brygada 1918`, async ({ browser }) => {
      const page = await openKit(browser, url, size);

      // Shriftlar yuklangan va o'zbek belgilari (ʻ U+02BB, ʼ U+02BC) shu shriftning o'zida
      const fonts = await page.evaluate(() => [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family.replace(/"/g, "")));
      expect(fonts).toEqual(expect.arrayContaining(["Onest", "Brygada 1918"]));
      expect(await page.evaluate(() => getComputedStyle(document.querySelector("[data-type=h1]") as Element).fontFamily)).toContain("Brygada 1918");
      expect(await page.evaluate(() => getComputedStyle(document.querySelector("[data-type=base]") as Element).fontFamily)).toContain("Onest");
      expect(await page.evaluate(() => getComputedStyle(document.querySelector("[data-type=base]") as Element).fontSize)).toBe("15px");

      // Tokenlar CSS o'zgaruvchisida, yorug' va tungi qiymat bilan
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--ds-brand").trim())).toBe("47 125 91");
      expect(await page.evaluate(bg("[data-testid=kit]"))).toBe("rgb(225, 234, 227)");
      // Har token ikki marta: yorug' va tungi qiymati
      expect(await page.locator("[data-token=pencil]").count()).toBe(2);
      expect(await overflowX(page)).toBeLessThanOrEqual(0);
      await shot(page, `a-${app}-${size.width}`);

      await page.getByRole("button", { name: "Tungi rejim" }).click();
      expect(await page.evaluate(bg("[data-testid=kit]"))).toBe("rgb(17, 20, 24)");
      await shot(page, `a-${app}-${size.width}-tungi`);
      await page.context().close();
    });
  }
}

// R-04 dan: sahifa foni redesign tokeni (ground), eski sahifalar ham shu fonda. Shrift sahifalar yangilanguncha eski
test("Mini App: eski sahifalar hamon Manrope'da, fon yangi tokenda", async ({ page }) => {
  await page.goto("http://127.0.0.1:5180/");
  await page.locator("#root > *").first().waitFor();
  const body = await page.evaluate(() => {
    const s = getComputedStyle(document.body);
    return { font: s.fontFamily, bg: s.backgroundColor };
  });
  expect(body.font).toContain("Manrope");
  expect(body.bg).toBe("rgb(225, 234, 227)");
});

test("eski ko'rinish o'zgarmadi: panel hamon o'z shrifti va foni", async ({ page }) => {
  await page.goto("http://127.0.0.1:5181/admin/");
  await page.locator("#root > *").first().waitFor();
  const body = await page.evaluate(() => {
    const s = getComputedStyle(document.body);
    return { font: s.fontFamily, bg: s.backgroundColor };
  });
  expect(body.font).toContain("Inter");
  expect(body.font).not.toContain("Onest");
  // Panel foni theme-palette.js dan: ds tokeni (--ds-ground) emas
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--ds-ground").trim())).toBe("225 234 227");
  expect(body.bg).not.toBe("rgba(0, 0, 0, 0)");
});
