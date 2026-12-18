import { expect, test } from "@playwright/test";
import { KIT_APPS, KIT_SIZES, openKit, overflowX, shot } from "./kit";

// R-01b: asosiy komponentlar (packages/ui). Har biri /_kit da, ikkala ilovada, telefon va kompyuter o'lchamida.

const css = (el: Element, prop: string) => getComputedStyle(el).getPropertyValue(prop);

for (const { app, url } of KIT_APPS) {
  for (const size of KIT_SIZES) {
    test(`komponentlar ${app} ${size.width}px`, async ({ browser }) => {
      const page = await openKit(browser, url, size);
      const kit = page.getByTestId("kit");

      // Tugma: 50px, brend fonida oq; to'q yashil blok ichida oq fonda
      const save = kit.getByRole("button", { name: "Saqlash va 39 ota-onaga yuborish" });
      expect((await save.boundingBox())?.height).toBeGreaterThanOrEqual(50);
      expect(await save.evaluate(css, "background-color")).toBe("rgb(47, 125, 91)");
      expect(await kit.getByRole("button", { name: "Esse yozish" }).evaluate(css, "background-color")).toBe("rgb(255, 255, 255)");
      await expect(kit.getByRole("button", { name: "Kutilmoqda", exact: true })).toBeDisabled();

      // Bosiladigan joy kamida 44px, ro'yxat qatori 58px
      expect((await kit.getByRole("button", { name: "Bildirishnomalar" }).boundingBox())?.width).toBeGreaterThanOrEqual(44);
      for (const row of await page.getByTestId("kit-list").locator("li").all()) {
        expect((await row.boundingBox())?.height).toBeGreaterThanOrEqual(58);
      }

      // AI belgisi: uzuq ramka (rangdan tashqari shakl bilan ham farqlanadi)
      expect(await kit.getByText("AI taxmini", { exact: true }).first().evaluate(css, "border-top-style")).toBe("dashed");

      // Yagona tab va filtr: bittasi tanlangan
      const seg = kit.getByRole("radiogroup", { name: "Esse holati" });
      await seg.getByRole("radio", { name: "Baholangan" }).click();
      await expect(seg.getByRole("radio", { name: "Baholangan" })).toBeChecked();
      await expect(seg.getByRole("radio", { name: "Hammasi" })).not.toBeChecked();
      const chips = kit.getByRole("radiogroup", { name: "Guruh" });
      await chips.getByRole("radio", { name: "Qarzdor" }).click();
      await expect(chips.getByRole("radio", { name: "Qarzdor" })).toBeChecked();

      // Maydon: nom bilan bog'langan, xato o'qiladi
      await kit.getByLabel("Ism va familiya").fill("Dilnoza Karimova");
      await expect(kit.getByLabel("Telefon")).toHaveAttribute("aria-invalid", "true");
      await expect(kit.getByText("Raqam 9 ta belgidan iborat")).toBeVisible();

      // Xato holati: qayta urinish ishlaydi
      await kit.getByRole("button", { name: "Qayta urinish" }).click();
      await expect(kit.getByText("Qayta urinildi: 1 marta.")).toBeVisible();

      // Pastki menyu
      const nav = kit.getByRole("navigation", { name: "Asosiy menyu" });
      await nav.getByRole("button", { name: /Natijalar/ }).click();
      await expect(nav.getByRole("button", { name: /Natijalar/ })).toHaveAttribute("aria-current", "page");

      expect(await overflowX(page)).toBeLessThanOrEqual(0);
      await shot(page, `b-${app}-${size.width}`);

      // Pastdan chiqadigan oyna: ochiladi, Esc yopadi, tugma ham yopadi
      await kit.getByRole("button", { name: "Toʻlovni belgilash" }).click();
      const sheet = page.getByRole("dialog", { name: "Dilnoza Karimova, dekabr" });
      await expect(sheet).toBeVisible();
      await page.screenshot({ path: `e2e/.results/kit/b-${app}-${size.width}-oyna.png` });
      await page.keyboard.press("Escape");
      await expect(sheet).toBeHidden();
      await kit.getByRole("button", { name: "Toʻlovni belgilash" }).click();
      await sheet.getByRole("button", { name: "350 000 soʻm qabul qilindi" }).click();
      await expect(sheet).toBeHidden();

      await page.getByRole("button", { name: "Tungi rejim" }).click();
      await shot(page, `b-${app}-${size.width}-tungi`);
      await page.context().close();
    });
  }
}
