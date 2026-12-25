import { PrismaClient } from "@onatili/db";
import { signInitData } from "@onatili/shared/server";
import { expect, test } from "@playwright/test";
import { E2E_OWNER } from "../playwright.config";
import { shot } from "./app";
import { newTgId } from "./telegram";

// R-10d: guruh essesi. Kompyuterda rasm faylini qatorga tashlash; ketma-ket kamera tugmasi.

const API = "http://127.0.0.1:4100/api";
const ADMIN = "http://127.0.0.1:5181/admin";
const prisma = new PrismaClient();
// 1x1 PNG
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
let batchId = "";

test.beforeAll(async () => {
  const g = await prisma.group.create({ data: { name: "E2Egroup guruh" } });
  for (const n of ["Aziza", "Bekzod"]) {
    const u = await prisma.user.create({ data: { telegramId: BigInt(newTgId()), firstName: `${n} E2Egroup`, role: "STUDENT" } });
    await prisma.studentProfile.create({ data: { userId: u.id, groupId: g.id, mode: "OFFLINE", parentLinkCode: `E2E${u.id.slice(-10)}` } });
  }
  batchId = (await prisma.essayBatch.create({ data: { groupId: g.id, groupName: g.name, prompt: "E2E guruh essesi: mening shahrim" } })).id;
});
test.afterAll(async () => {
  await prisma.essayBatch.deleteMany({ where: { groupName: "E2Egroup guruh" } });
  await prisma.user.deleteMany({ where: { firstName: { endsWith: "E2Egroup" } } });
  await prisma.group.deleteMany({ where: { name: "E2Egroup guruh" } });
  await prisma.$disconnect();
});

test("1440: varaq faylini o'quvchi qatoriga tashlash; ketma-ket kamera tugmasi", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "uz-UZ", extraHTTPHeaders: { "x-real-ip": "10.8.9.9" } });
  const page = await ctx.newPage();
  const user = JSON.stringify({ id: newTgId(), first_name: "Ustoz", username: E2E_OWNER });
  const initData = signInitData({ auth_date: String(Math.floor(Date.now() / 1000)), user }, process.env.BOT_TOKEN ?? "");
  const res = await fetch(`${API}/auth/telegram`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-real-ip": "10.8.9.8" },
    body: JSON.stringify({ initData, admin: true }),
  });
  const session = JSON.stringify({ ...(await res.json()), expiresAt: Date.now() + 864e5 });
  await page.addInitScript(`sessionStorage.setItem("onatili-admin-session", ${JSON.stringify(session)});`);
  await page.route(/telegram\.org/, (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: "" }));

  await page.goto(`${ADMIN}/baholash/guruh?batch=${batchId}`);
  await expect(page.getByText("Aziza E2Egroup")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("button", { name: /Ketma-ket suratga olish \(2 ta/ })).toBeVisible();
  await shot(page, "grading-group", "batch-1440");

  const row = page.locator("div.flex.flex-wrap", { hasText: "Aziza E2Egroup" }).last();
  const dt = await page.evaluateHandle((b64) => {
    const bin = atob(b64);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const d = new DataTransfer();
    d.items.add(new File([bytes], "varaq.png", { type: "image/png" }));
    return d;
  }, PNG);
  await row.dispatchEvent("drop", { dataTransfer: dt });
  await expect(row.getByText("1 varaq")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: /Ketma-ket suratga olish \(1 ta/ })).toBeVisible();
  await shot(page, "grading-group", "dropped-1440");

  // 390: tugma va qatorlar telefonda sig'adi
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)).toBe(false);
  await shot(page, "grading-group", "batch-390");
});
