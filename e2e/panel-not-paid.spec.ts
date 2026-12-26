import { PrismaClient } from "@onatili/db";
import { addDays, tashkentToday } from "@onatili/shared";
import { expect, test, type Page } from "@playwright/test";
import { openPanel, settle } from "./panel";
import { newTgId } from "./telegram";

// Toʻlovlar → «Toʻlamadi» (tolov-6b, tasdiqlangan rasm 2026-12-26) va «Arxiv». Haqiqiy API va baza bilan

const prisma = new PrismaClient();
const TAG = `E2Enp${Math.random().toString(36).slice(2, 7)}`;
const today = tashkentToday();
const col = (ymd: string) => new Date(`${ymd}T00:00:00Z`);
const SIZES = [320, 360, 375, 393, 412, 430, 1440];
const userIds: string[] = [];
let groupId = "";
let first = "";

test.use({ actionTimeout: 15_000 });
test.beforeAll(async () => {
  groupId = (await prisma.group.create({ data: { name: `${TAG} 9:00`, monthlyFeeUzs: 500_000 } })).id;
  for (const [i, firstName] of ["Akmal", "Dilnoza"].entries()) {
    const u = await prisma.user.create({
      data: {
        telegramId: BigInt(newTgId()),
        firstName,
        lastName: "Joʻrayev",
        phone: `+99890000100${i}`,
        role: "STUDENT",
        student: { create: { parentLinkCode: `${TAG}${i}`, startedOn: col(addDays(today, -56 + i * 30)), groupId, mode: "OFFLINE" } },
      },
      include: { student: true },
    });
    userIds.push(u.id);
    first ||= u.student?.id ?? "";
  }
  await prisma.studentContact.create({ data: { studentId: first, relation: "Otasi", name: "Rahim", phone: "+998900002000" } });
  const note = (days: number, kind: "CALL" | "REASON", text: string) =>
    prisma.paymentFollowUp.create({
      data: { studentId: first, month: today.slice(0, 7), kind, note: text, createdAt: new Date(Date.now() - days * 86_400_000) },
    });
  await note(6, "REASON", "maosh olgach toʻlaymiz dedi");
  await note(14, "CALL", "koʻtarmadi");
});
test.afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  await prisma.group.delete({ where: { id: groupId } });
  await prisma.$disconnect();
});

const row = (page: Page, name: string) => page.getByRole("listitem").filter({ hasText: name });
const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${test.info().project.name}-${name}.png` });
};
const outside = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("main *, [role=dialog] *, [role=status]")]
      .filter((el) => !el.closest("[role=radiogroup]") && el.closest("[role=radiogroup]") === null)
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 1 && r.height > 1 && (r.right > innerWidth + 0.5 || r.left < -0.5);
      })
      .map((el) => el.innerText.slice(0, 40)),
  );
const toast = (page: Page, text: string) => page.getByRole("status").filter({ hasText: text });

test("«Toʻlamadi»: sababi va oldingi yozuvlar, qoʻngʻiroq; klaviatura ochiq; hamma enlikda sigʻadi", async ({ browser }) => {
  test.setTimeout(120_000);
  const page = await openPanel(browser, { width: 360, height: 800 }, `/tolovlar?group=${groupId}`);
  await expect(row(page, "Akmal")).toContainText(/dan qarzdor, 56\skun/, { timeout: 30_000 });
  await expect(page.getByRole("button", { name: "2 qarzdorga eslatish" })).toBeVisible();
  await row(page, "Akmal").getByRole("button", { name: "Toʻlamadi" }).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByRole("button", { name: /^Sababi/ })).toContainText("maosh olgach toʻlaymiz dedi");
  await expect(sheet.getByRole("button", { name: /^Sababi/ })).toContainText("qoʻngʻiroq qildim, koʻtarmadi");
  for (const width of SIZES) {
    await page.setViewportSize({ width, height: 800 });
    await settle(page);
    expect(await outside(page), `${width}`).toEqual([]);
    await shot(page, `tolamadi-${width}`);
  }
  await page.setViewportSize({ width: 320, height: 640 });
  await sheet.getByRole("button", { name: /^Qoʻngʻiroq qilish/ }).click();
  await expect(sheet.getByRole("link", { name: /Oʻquvchiga/ })).toHaveAttribute("href", "tel:+998900001000");
  await expect(sheet.getByRole("link", { name: /Otasiga/ })).toHaveAttribute("href", "tel:+998900002000");
  expect(await outside(page)).toEqual([]);
  await shot(page, "qongiroq-320");
  await sheet.getByRole("button", { name: "Koʻtarmadi" }).click();
  await sheet.getByRole("button", { name: "Qoʻngʻiroq qildim" }).click();
  await expect(toast(page, "Yozib qoʻyildi")).toBeVisible();
  await toast(page, "Yozib qoʻyildi").getByRole("button", { name: "Qaytarish" }).click();
  await expect(toast(page, "Qaytarildi")).toBeVisible();
  expect(await prisma.paymentFollowUp.count({ where: { studentId: first } })).toBe(2);

  await row(page, "Akmal").getByRole("button", { name: "Toʻlamadi" }).click();
  await sheet.getByRole("button", { name: /^Sababi/ }).click();
  await page.setViewportSize({ width: 320, height: 360 }); // klaviatura ochiq
  const text = sheet.getByLabel("Sababi");
  await text.fill("Ota-onasi safarda, yangi yildan keyin toʻlaydi");
  await expect(text).toBeInViewport();
  await shot(page, "sababi-320-klaviatura");
  await page.setViewportSize({ width: 320, height: 640 });
  expect(await outside(page)).toEqual([]);
  await shot(page, "sababi-320");
  await sheet.getByRole("button", { name: "Saqlash" }).click();
  await row(page, "Akmal").getByRole("button", { name: "Toʻlamadi" }).click();
  await expect(sheet.getByRole("button", { name: /^Sababi/ })).toContainText("yangi yildan keyin toʻlaydi");
  await page.context().close();
});

test("«Ketgan»: tasdiqsiz arxivga oʻtadi, xabardan va sahifa yangilangach «Arxiv»dan qaytariladi", async ({ browser }) => {
  test.setTimeout(120_000);
  const page = await openPanel(browser, { width: 375, height: 800 }, `/tolovlar?group=${groupId}`);
  const leave = async () => {
    await row(page, "Dilnoza").getByRole("button", { name: "Toʻlamadi" }).click({ timeout: 30_000 });
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /^Ketgan/ })
      .click();
    await expect(toast(page, "Arxivga oʻtdi")).toBeVisible();
    await expect(row(page, "Dilnoza")).toHaveCount(0);
  };
  await leave();
  await shot(page, "ketgan-375");
  await toast(page, "Arxivga oʻtdi").getByRole("button", { name: "Qaytarish" }).click();
  await expect(row(page, "Dilnoza")).toBeVisible();

  await leave();
  await page.reload();
  await page
    .getByText(/^Arxiv/)
    .first()
    .click({ timeout: 30_000 });
  await expect(row(page, "Dilnoza")).toContainText("arxivga oʻtgan");
  await settle(page);
  expect(await outside(page)).toEqual([]);
  await shot(page, "arxiv-375");
  await row(page, "Dilnoza").getByRole("button", { name: "Qaytarish" }).click();
  await expect(row(page, "Dilnoza")).toHaveCount(0);
  const kinds = await prisma.studentGroupEvent.findMany({ where: { student: { userId: userIds[1] } }, orderBy: { at: "asc" } });
  expect(kinds.map((k) => k.kind)).toEqual(["JOINED", "ARCHIVED", "RETURNED", "ARCHIVED", "RETURNED"]);
  await page.context().close();
});
