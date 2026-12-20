import { expect, test } from "@playwright/test";
import { KIT_APPS, KIT_SIZES, openKit, overflowX, shot } from "./kit";

// R-01c: siyoh va qalam. Ustoz bahosi va AI taxmini rangdan tashqari shakl bilan ham farqlanadi (DESIGN.md).

const css = (el: Element, prop: string) => getComputedStyle(el).getPropertyValue(prop);

for (const { app, url } of KIT_APPS) {
  for (const size of KIT_SIZES) {
    test(`esse belgilari ${app} ${size.width}px`, async ({ browser }) => {
      const page = await openKit(browser, url, size);
      const ink = page.getByTestId("kit-ink");
      const pencil = page.getByTestId("kit-pencil");

      // Mezon chizig'i: 12 ustun, 5 guruh, jami ball ekran o'quvchisiga aytiladi
      const teacher = ink.getByRole("img", { name: "Ustoz bahosi: 12 band boʻyicha ball, jami 21 / 24" });
      await expect(teacher).toBeVisible();
      await expect(teacher.locator("i")).toHaveCount(12);
      await expect(teacher.locator("> span")).toHaveCount(5);
      await expect(ink.getByText("Yaxlitlik")).toBeVisible();

      // Siyoh: to'la chiziq; qalam: uzuq ramka va uzuq chiziq
      const ai = pencil.getByRole("img", { name: /^AI taxmini: 12 band/ });
      expect(await ai.locator("i").first().evaluate(css, "outline-style")).toBe("dashed");
      expect(await teacher.locator("i").first().evaluate(css, "outline-style")).toBe("none");
      const aiScore = pencil.getByRole("img", { name: "AI taxmini: 17,5 / 24" });
      expect(await aiScore.evaluate(css, "border-bottom-style")).toBe("dashed");
      expect(await aiScore.evaluate(css, "color")).toBe("rgb(107, 119, 112)");
      const inkScore = ink.getByRole("img", { name: "Ustoz bahosi: 21 / 24" });
      expect(await inkScore.evaluate(css, "border-bottom-width")).toBe("0px");
      expect(await inkScore.evaluate(css, "font-family")).toContain("Brygada 1918");
      expect(await pencil.locator("[data-variant=ai]").last().evaluate(css, "border-left-style")).toBe("dashed");

      // Ustoz so'zi: to'la chiziq, serif; zaif band qizil
      const card = page.getByTestId("kit-teacher");
      expect(await card.locator("figure").evaluate(css, "border-left-style")).toBe("solid");
      expect(await card.locator("blockquote").evaluate(css, "font-family")).toContain("Brygada 1918");
      await expect(card.getByText("Sherzod Abduxalimov, bugun 16:40")).toBeVisible();
      await expect(card.locator("i[data-low]")).toHaveCount(1);
      expect(await card.locator("i[data-low]").evaluate(css, "background-image")).toContain("179, 38, 30");

      // Ro'yxatdagi kichik chiziq qatorga sig'adi
      const mini = page
        .getByTestId("kit-bands-list")
        .getByRole("img", { name: /^Ustoz bahosi: 12 band/ })
        .first();
      expect((await mini.boundingBox())?.height).toBe(22);

      // Varaq: belgilar varaq ichida, kichik varaq bosiladi
      // Daraja va davomat chizig'i (R-04b): kelmagan kun rangdan tashqari shakl bilan ham farqlanadi (ichi bo'sh ramka, bahosiz)
      const marks = page.getByTestId("kit-grade");
      await expect(marks.locator("[data-grade]")).toHaveText("B+");
      const strip = marks.getByRole("img", { name: "8 darsdan 7 tasiga keldi" });
      await expect(strip.locator("i")).toHaveCount(10);
      await expect(strip.locator("[data-status=absent]")).toHaveText("");
      await expect(strip.locator("[data-status=present]").first()).toHaveText("4");

      const sheets = page.getByTestId("kit-sheet");
      const sheet = sheets.getByRole("img", { name: "1-varaq, ustoz belgilagan 4 ta xato: vergul, imlo, takror, vergul" });
      const box = await sheet.boundingBox();
      for (const label of await sheet.locator("span > span").all()) {
        const b = await label.boundingBox();
        expect(b && box && b.x >= box.x && b.x + b.width <= box.x + box.width).toBe(true);
      }
      await sheets.getByRole("button", { name: "2-varaq" }).click();
      await expect(sheets.getByText("2-varaq ochildi")).toBeVisible();
      await sheets.getByRole("button", { name: "Varaq qoʻshish" }).click();
      await expect(sheets.getByText("3-varaq ochildi")).toBeVisible();

      expect(await overflowX(page)).toBeLessThanOrEqual(0);
      await shot(page, `c-${app}-${size.width}`);
      await page.getByTestId("kit-essay").screenshot({ path: `e2e/.results/kit/c-${app}-${size.width}-esse.png` });

      // Tungi rejim: siyoh fondan ajraladi (deep emas, brand-ink)
      await page.getByRole("button", { name: "Tungi rejim" }).click();
      expect(await card.locator("figure").evaluate(css, "border-left-color")).toBe("rgb(95, 200, 178)");
      await page.getByTestId("kit-essay").screenshot({ path: `e2e/.results/kit/c-${app}-${size.width}-esse-tungi.png` });
      await page.context().close();
    });
  }
}
