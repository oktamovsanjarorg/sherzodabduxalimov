import { expect, test } from "@playwright/test";
import { KIT_APPS, KIT_SIZES, openKit, overflowX, shot } from "./kit";

// R-01e: panel komponentlari (Tabs, Pane, Stat, Flow, Switch, Check, Kbd, Blocker, StaleBar, DateField).
// Yorug' va tungi rejimda, ikkala ilovada, telefon va kompyuter o'lchamida. Bosiladigan joy 40 px dan kichik emas.

for (const { app, url } of KIT_APPS) {
  for (const size of KIT_SIZES) {
    test(`panel komponentlari ${app} ${size.width}px`, async ({ browser }) => {
      const page = await openKit(browser, url, size, { locale: "en-US" });
      const kit = page.getByTestId("kit-panel");

      // Tabs: tanlangani aria-selected, ← → o'tkazadi
      const tabs = kit.getByRole("tablist", { name: "Sozlamalar boʻlimlari" });
      await expect(tabs.getByRole("tab", { name: "Xodimlar" })).toHaveAttribute("aria-selected", "true");
      await tabs.getByRole("tab", { name: "Xodimlar" }).focus();
      await page.keyboard.press("ArrowRight");
      await expect(tabs.getByRole("tab", { name: "Guruhlar" })).toHaveAttribute("aria-selected", "true");

      // Flow: joriy qadam belgilangan, har birida nechta qolgani
      await expect(kit.getByRole("list", { name: "Sinov qadamlari" }).locator("[aria-current=step]")).toContainText("12 ta qoldi");

      // Switch: darhol o'zgaradi, natijasi yozilgan gap ham o'zgaradi
      const sw = kit.getByRole("switch");
      await expect(sw).toBeChecked();
      await sw.click();
      await expect(sw).not.toBeChecked();
      await expect(kit.getByText("Ota-onalarga yuborilmaydi")).toBeVisible();

      // Check
      const check = kit.getByRole("checkbox", { name: "Toʻlov ruxsati" });
      await check.click();
      await expect(check).toBeChecked();

      // Kbd faqat kompyuterda
      const kbd = kit.locator("kbd").first();
      if (size.width >= 1024) await expect(kbd).toBeVisible();
      else await expect(kbd).toBeHidden();

      // DateField: brauzer tili inglizcha bo'lsa ham "18-dekabr"
      const date = kit.getByRole("button", { name: /Toʻlov sanasi/ });
      await expect(date).toContainText("18-dekabr");
      expect(await date.textContent()).not.toMatch(/\//);
      await date.click();
      await kit.getByRole("button", { name: "Juma, 25-dekabr" }).click();
      await expect(date).toContainText("25-dekabr");
      await date.click();
      await page.keyboard.press("Escape");
      await expect(kit.getByRole("dialog")).toBeHidden();

      // Blocker va StaleBar
      await expect(kit.getByText("Ish band")).toBeVisible();
      await expect(kit.getByText("Internet yoʻq.")).toBeVisible();

      // 40 px dan kichik bosiladigan joy 0 ta
      const small = await kit
        .locator("button:visible, [role=tab]:visible")
        .evaluateAll((els) =>
          els.map((e) => ({ t: e.getAttribute("aria-label") ?? e.textContent, h: e.getBoundingClientRect().height })).filter((b) => b.h < 40),
        );
      expect(small).toEqual([]);
      expect(await overflowX(page)).toBeLessThanOrEqual(0);
      await shot(page, `e-${app}-${size.width}`);

      await page.getByRole("button", { name: "Tungi rejim" }).click();
      await shot(page, `e-${app}-${size.width}-tungi`);
      await page.context().close();
    });
  }
}
