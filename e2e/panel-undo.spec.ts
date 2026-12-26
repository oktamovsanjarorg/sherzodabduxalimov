import { PrismaClient } from "@onatili/db";
import { addDays, monthOfYmd, tashkentToday } from "@onatili/shared";
import { expect, test, type Page } from "@playwright/test";
import { goTo, openPanel, settle } from "./panel";
import { newTgId } from "./telegram";

// Oʻquvchi sahifasi → «Toʻlov» va Online obunalar: bekor qilish va «Yozildi · Qaytarish». Haqiqiy API va baza bilan

const prisma = new PrismaClient();
const TAG = `E2Eundo${Math.random().toString(36).slice(2, 8)}`;
const today = tashkentToday();
const col = (ymd: string) => new Date(`${ymd}T00:00:00Z`);
test.use({ actionTimeout: 15_000 });
const SIZES = [320, 360, 375, 393, 412, 430, 1440];
const userIds: string[] = [];
let planId = "";
let groupId = "";

test.beforeAll(async () => {
  planId = (await prisma.plan.create({ data: { name: `${TAG} Oylik obuna`, priceUzs: 500_000, durationDays: 30, sortOrder: -50 } })).id;
  groupId = (await prisma.group.create({ data: { name: `${TAG} Du-Chor-Ju 9:00`, monthlyFeeUzs: 500_000 } })).id;
});
test.afterAll(async () => {
  await prisma.payment.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.subscription.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  await prisma.plan.delete({ where: { id: planId } });
  await prisma.group.delete({ where: { id: groupId } });
  await prisma.$disconnect();
});

async function student(name: string, inGroup: boolean) {
  const u = await prisma.user.create({
    data: {
      telegramId: BigInt(newTgId()),
      firstName: name,
      lastName: "Abdurahmonova-Toʻxtamurodova",
      role: "STUDENT",
      student: { create: { parentLinkCode: `${TAG}${name}`, startedOn: col(addDays(today, -80)), ...(inGroup ? { groupId, mode: "OFFLINE" as const } : {}) } },
    },
    include: { student: true },
  });
  userIds.push(u.id);
  return { userId: u.id, id: u.student?.id ?? "" };
}
/** Tasdiqlangan toʻlov obunasi bilan; `receipt`: haqiqiy chek */
async function paid(userId: string, receipt: boolean) {
  const sub = await prisma.subscription.create({ data: { userId, planId, startsAt: new Date(), endsAt: new Date(Date.now() + 30 * 86_400_000) } });
  await prisma.payment.create({
    data: { userId, planId, method: "MANUAL", amountUzs: 500_000, status: "APPROVED", subscriptionId: sub.id, receiptUrl: receipt ? "receipts/e2e.jpg" : null },
  });
}
const shot = async (page: Page, name: string) => {
  await settle(page);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${test.info().project.name}-${name}.png`, fullPage: name.startsWith("karta") });
};
/** overflow-x: clip bor, scrollWidth yetmaydi: har elementning cheti ekran bilan solishtiriladi */
const outside = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("main *, [role=dialog] *, [role=status]")]
      .filter((el) => !el.closest("[role=radiogroup]"))
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 1 && r.height > 1 && (r.right > innerWidth + 0.5 || r.left < -0.5);
      })
      .map((el) => el.innerText.slice(0, 40)),
  );
const back = (page: Page) => page.getByRole("status").getByRole("button", { name: "Qaytarish" });

test("Karta: summasi toʻliq koʻrinadi, bekor qilinadi, qatori tarixda qoladi; hamma enlikda sigʻadi", async ({ browser }) => {
  test.setTimeout(120_000);
  const s = await student("Shahnozaxon", true);
  const old = addDays(today, -50);
  await prisma.offlinePayment.create({
    data: {
      studentId: s.id,
      month: monthOfYmd(old),
      amountUzs: 300_000,
      priceUzs: 500_000,
      note: "Naqd",
      periodStart: col(old),
      periodEnd: col(addDays(old, 29)),
    },
  });
  await paid(s.userId, true);
  await prisma.payment.create({ data: { userId: s.userId, method: "MANUAL", isGroupFee: true, amountUzs: 1_500_000, receiptUrl: "receipts/e2e.jpg" } });
  const page = await openPanel(browser, { width: 393, height: 800 }, `/oquvchilar/${s.id}?tab=billing`);
  const list = page.getByRole("list", { name: "Ilovadagi toʻlovlar" });
  await expect(list.getByText(/^500\s000\ssoʻm$/)).toBeVisible({ timeout: 30_000 });
  for (const width of SIZES) {
    await page.setViewportSize({ width, height: 800 });
    await settle(page);
    expect(await outside(page), `${width}`).toEqual([]);
    await shot(page, `karta-${width}`);
  }
  await page.setViewportSize({ width: 360, height: 800 });
  await list.getByRole("listitem").filter({ hasText: "tasdiqlangan" }).getByRole("button", { name: "Bekor qilish" }).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByRole("button", { name: "Xato bosildi" })).toBeVisible();
  expect(await outside(page)).toEqual([]);
  await shot(page, "sabab-360");
  await sheet.getByRole("button", { name: "Toʻlovni bekor qilish" }).click(); // sababni tanlash shart emas
  await expect(list).toContainText("bekor qilingan");

  const month = page
    .locator("main")
    .getByText(/300\s000 soʻm/)
    .first();
  await expect(month).toBeVisible();
  await page.getByRole("button", { name: "Toʻlovni bekor qilish" }).first().click();
  await page.getByRole("button", { name: "Ha", exact: true }).click();
  await expect(page.getByText(/uchun 300\s000\ssoʻm, .* bekor qilingan/)).toBeVisible();
  expect(await prisma.offlinePayment.count({ where: { studentId: s.id } })).toBe(0);
  expect(await outside(page)).toEqual([]);
  await shot(page, "karta-bekor-360");
  await page.context().close();
});

test("«Toʻladi» va «Pul toʻladi»: pastda «Qaytarish», bosilsa bosilmagandek", async ({ browser }) => {
  test.setTimeout(120_000);
  const inGroup = await student("Farruh", true);
  const online = await student("Lola", false);
  const page = await openPanel(browser, { width: 320, height: 640 }, `/oquvchilar/${inGroup.id}?tab=billing`);
  await page.getByRole("button", { name: "Toʻladi", exact: true }).first().click({ timeout: 30_000 });
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("button", { name: /qabul qilindi/ }).click();
  await expect(back(page)).toBeVisible();
  // Pastda: barmoq yetadigan joyda, lekin menyuni yopmaydi
  const box = await page.getByRole("status").boundingBox();
  expect(box?.y ?? 0).toBeGreaterThan(400);
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThan(640 - 50);
  expect(await outside(page)).toEqual([]);
  await shot(page, "yozildi-320");
  expect(await prisma.offlinePayment.count({ where: { studentId: inGroup.id } })).toBe(1);
  await back(page).click();
  await expect(page.getByText("Qaytarildi")).toBeVisible();
  expect(await prisma.offlinePayment.count({ where: { studentId: inGroup.id } })).toBe(0);

  await page.setViewportSize({ width: 430, height: 800 });
  await goTo(page, `/oquvchilar/${online.id}?tab=billing`);
  await page.getByRole("button", { name: "Pul toʻladi" }).click();
  await page.getByRole("button", { name: new RegExp(TAG) }).click();
  await expect(back(page)).toBeVisible();
  await shot(page, "pul-toladi-430");
  await back(page).click();
  await expect(page.getByRole("list", { name: "Ilovadagi toʻlovlar" })).toContainText("bekor qilingan");
  await expect(page.getByRole("button", { name: "Pul toʻladi" })).toBeVisible();
  expect(await prisma.subscription.count({ where: { userId: online.userId, status: "ACTIVE" } })).toBe(0);
  await page.context().close();
});

test("Online obunalar: haqiqiy chekda «Puli ham bekor qilinsinmi?», qoʻlda yozilganda birga bekor boʻladi", async ({ browser }) => {
  test.setTimeout(120_000);
  const byReceipt = await student("Chekli", false);
  const byHand = await student("Qoʻlda", false);
  await paid(byReceipt.userId, true);
  await paid(byHand.userId, false);
  const page = await openPanel(browser, { width: 320, height: 700 }, "/tolovlar?tab=SUBS");
  const line = (name: string) => page.locator("main .card > div").filter({ hasText: name });
  await line("Chekli").getByRole("button", { name: "Bekor qilish" }).click({ timeout: 30_000 });
  await expect(page.getByRole("dialog")).toContainText("Puli ham bekor qilinsinmi?");
  expect(await outside(page)).toEqual([]);
  await shot(page, "puli-ham-320");
  await page.getByRole("button", { name: "Yoʻq, faqat obuna yopilsin" }).click();
  await expect(line("Chekli")).toHaveCount(0);
  await line("Qoʻlda").getByRole("button", { name: "Bekor qilish" }).click();
  await line("Qoʻlda").getByRole("button", { name: "Ha", exact: true }).click();
  await expect(line("Qoʻlda")).toHaveCount(0);
  const status = async (userId: string) => (await prisma.payment.findFirstOrThrow({ where: { userId } })).status;
  expect([await status(byReceipt.userId), await status(byHand.userId)]).toEqual(["APPROVED", "REJECTED"]);
  await page.context().close();
});
