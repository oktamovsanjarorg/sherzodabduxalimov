import { defineConfig, devices } from "@playwright/test";
import { existsSync } from "node:fs";

// Lokal: .env (BOT_TOKEN, DATABASE_URL, REDIS_URL). CI: env workflow'da beriladi.
// Tuzilishi samarqand-matematika'dagidek (ikki loyiha keyin birlashadi: farq qilmasin)
if (existsSync(".env")) process.loadEnvFile(".env");

/** Brauzer testlari uchun ustoz username'i: API shu nom bilan kirganni TEACHER qiladi */
export const E2E_OWNER = "e2e_browser_owner";

const CI = !!process.env.CI;
const apiEnv = {
  OWNER_USERNAMES: E2E_OWNER,
  OWNER_IDS: "",
  API_PORT: "4100",
  ADMIN_URL: "http://127.0.0.1:5181/admin",
  // Testlarda bot yangiliklari ustozlarga yuborilmasin
  RELEASE_NOTES: "0",
  AI_PROVIDER: "none",
};

export default defineConfig({
  testDir: "e2e",
  globalTeardown: "./e2e/teardown.ts",
  outputDir: "e2e/.results",
  fullyParallel: false,
  workers: 1,
  retries: CI ? 1 : 0,
  reporter: CI ? [["list"], ["html", { open: "never", outputFolder: "e2e/.report" }]] : "list",
  use: {
    ...devices["Pixel 7"],
    // Telegram Mini App telefon ekranida ochiladi
    locale: "uz-UZ",
    timezoneId: "Asia/Tashkent",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
  },
  projects: [
    { name: "chromium" },
    {
      // T-04: iPhone (Safari) dvigateli. Telegram iOS'da shu ishlaydi: Chromium bunga kafolat bermaydi
      name: "webkit",
      testMatch:
        /\/(smoke|absence|query-cache|greeting|pay|profile|chat|parents|parent-pay|practice|attempt|panel-messages|panel-announce|panel-partial|panel-chat-receipt|panel-undo|panel-not-paid|panel-stats)\.spec\.ts/,
      use: { ...devices["iPhone 14"], launchOptions: {} },
    },
  ],
  webServer: [
    {
      // build'dan keyin (CI'da `pnpm build` oldin ishlaydi); .env bo'lmasa ham ishga tushadi
      command: "pnpm --filter @onatili/api start",
      url: "http://127.0.0.1:4100/api/health",
      env: apiEnv,
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: "pnpm --filter @onatili/miniapp dev",
      url: "http://127.0.0.1:5180",
      // .env.local dagi dev kirish (VITE_DEV_INIT_DATA) testga aralashmasin: kirish faqat Telegram stub orqali
      env: { VITE_DEV_INIT_DATA: "" },
      reuseExistingServer: false,
    },
    {
      // Admin panel: telefonda kesilib qolish testi (admin-mobile.spec.ts)
      command: "pnpm --filter @onatili/admin dev",
      url: "http://127.0.0.1:5181/admin/",
      reuseExistingServer: false,
    },
  ],
});
