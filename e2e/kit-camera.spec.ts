import { expect, test } from "@playwright/test";
import { KIT_APPS, KIT_SIZES, openKit, overflowX, shot } from "./kit";

// R-01d: DocCamera, compressImage va LogoLoader ikkala ilovada bitta nusxadan (packages/ui).
// Kamera brauzerning soxta qurilmasi bilan: haqiqiy oqim, surat va siqish ishlaydi.

test.use({
  launchOptions: {
    ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
  },
});

for (const { app, url } of KIT_APPS) {
  for (const size of KIT_SIZES) {
    test(`kamera ${app} ${size.width}px: ikki varaq, ko'rib chiqish, siqish`, async ({ browser }) => {
      const page = await openKit(browser, url, size, { permissions: ["camera"] });
      const card = page.getByTestId("kit-doc-camera");

      // Yuklanish belgisi: ikkala o'lchamda
      await expect(page.getByTestId("kit-loader").getByRole("status", { name: "Yuklanmoqda" })).toHaveCount(2);
      expect(await overflowX(page)).toBeLessThanOrEqual(0);
      await shot(page, `d-${app}-${size.width}`);

      await card.getByRole("button", { name: "Kamerani ochish" }).click();
      const shoot = page.getByRole("button", { name: "Suratga olish" });
      await expect(shoot).toBeEnabled();
      // Hali surat yo'q: «Tayyor» bosilmaydi
      await expect(page.getByRole("button", { name: "Tayyor (0)" })).toBeDisabled();

      // 1-varaq: qayta olish, keyin qabul qilish
      await shoot.click();
      await expect(page.getByText("Matn tiniq va varoq toʻliq koʻrinyaptimi?")).toBeVisible();
      await page.screenshot({ path: `e2e/.results/kit/d-${app}-${size.width}-korib-chiqish.png` });
      await page.getByRole("button", { name: "Qayta olish" }).click();
      await expect(page.getByRole("button", { name: "Tayyor (0)" })).toBeDisabled();
      await shoot.click();
      await page.getByRole("button", { name: "Qabul qilish" }).click();
      await expect(page.getByRole("button", { name: "Tayyor (1)" })).toBeEnabled();
      await page.screenshot({ path: `e2e/.results/kit/d-${app}-${size.width}-kamera.png` });

      // 2-varaq: chegaraga yetdi, kamera o'zi yopiladi
      await shoot.click();
      await page.getByRole("button", { name: "Qabul qilish" }).click();
      await expect(shoot).toBeHidden();
      await expect(card.getByRole("status")).toHaveText(/^2 ta surat olindi: \d+ KB, siqilgach \d+ KB\.$/);

      // Suratsiz yopish
      await card.getByRole("button", { name: "Kamerani ochish" }).click();
      await page.getByRole("button", { name: "Yopish" }).click();
      await expect(card.getByRole("status")).toHaveText("Surat olinmadi.");
      await page.context().close();
    });
  }
}

test("kamera ruxsati yo'q: tushunarli xabar, yopish ishlaydi", async ({ browser }) => {
  const page = await openKit(browser, KIT_APPS[0].url, KIT_SIZES[0]);
  // Ruxsat berilmagan qurilma: getUserMedia rad etadi
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("denied", "NotAllowedError"));
  });
  await page.getByRole("button", { name: "Kamerani ochish" }).click();
  await expect(page.getByText("Kamerani ochib boʻlmadi.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Suratga olish" })).toBeDisabled();
  await page.getByRole("button", { name: "Yopish" }).click();
  await expect(page.getByTestId("kit-doc-camera").getByRole("status")).toHaveText("Surat olinmadi.");
  await page.context().close();
});
