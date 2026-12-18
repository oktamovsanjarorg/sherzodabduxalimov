import type { Page } from "@playwright/test";
import { signInitData } from "@onatili/shared/server";

export interface TgUser {
  id: number;
  first_name: string;
  username?: string;
}

/** Brauzer testlari uchun Telegram ID oralig'i: API testlari bilan to'qnashmaydi, teardown shu oraliqni tozalaydi */
export const E2E_TG_MIN = 8_000_000_000;
export const E2E_TG_MAX = 8_900_000_000;
export const newTgId = () => E2E_TG_MIN + Math.floor(Math.random() * (E2E_TG_MAX - E2E_TG_MIN));

function botToken(): string {
  const token = process.env.BOT_TOKEN;
  if (!token) throw new Error("BOT_TOKEN kerak (.env)");
  return token;
}

/**
 * Mini App'ni Telegram ichidagidek ochadi: o'zimizdagi telegram-web-app skripti o'rniga imzolangan initData'li stub.
 * samarqand-matematika/e2e/telegram.ts bilan bir xil (u yerda skript telegram.org'dan, bu yerda /assets'dan).
 */
export async function openAsTelegram(page: Page, user: TgUser, path = "/") {
  const initData = signInitData({ auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify(user) }, botToken());
  const stub = `window.Telegram = { WebApp: {
    initData: ${JSON.stringify(initData)}, initDataUnsafe: {}, colorScheme: "light", themeParams: {},
    platform: "android", version: "8.0",
    ready() {}, expand() {}, setHeaderColor() {}, setBackgroundColor() {}, setBottomBarColor() {},
    disableVerticalSwipes() {}, enableClosingConfirmation() {}, disableClosingConfirmation() {},
    isVersionAtLeast() { return true; }, onEvent() {}, offEvent() {},
    BackButton: { show() {}, hide() {}, onClick() {}, offClick() {} },
    MainButton: { show() {}, hide() {}, setText() {}, setParams() {}, onClick() {}, offClick() {}, showProgress() {}, hideProgress() {}, enable() {}, disable() {} },
    HapticFeedback: { selectionChanged() {}, impactOccurred() {}, notificationOccurred() {} },
    openLink(url) { window.__openedLink = url; }, openTelegramLink(url) { window.__openedLink = url; },
  } };`;
  await page.route("**/assets/telegram-web-app-*.js", (r) => r.fulfill({ contentType: "text/javascript", body: stub }));
  // Kirish chegarasi (apps/api/src/setup.ts: bitta IP'dan daqiqasiga 30 ta) testlar soni oshganda tasodifiy yiqitmasin:
  // har Telegram foydalanuvchisi o'z "IP"sidan keladi, prod'dagidek (nginx X-Real-IP)
  await page.setExtraHTTPHeaders({ "x-real-ip": `10.${(user.id >> 16) & 255}.${(user.id >> 8) & 255}.${user.id & 255}` });
  await page.goto(`http://127.0.0.1:5180${path}`);
}
