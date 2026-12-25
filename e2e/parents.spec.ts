import { expect, test, type Locator, type Page } from "@playwright/test";
import type jsQR from "jsqr";
import type { Me } from "@onatili/shared";
import { overflowX, shot, signUpStudent } from "./app";
import { prisma } from "./parent";
import { openAsTelegram, type TgUser } from "./telegram";

// «Ota-onam» (Profil ichida): kim ulangani tepada, taklif havolasi uch xil yo'l bilan (Telegram, nusxa, QR).
// QR haqiqiy o'qish dasturi (jsQR) bilan ekrandagi rasmdan o'qiladi. Hammasi haqiqiy API bilan.

test.afterAll(() => prisma.$disconnect());

const list = (page: Page) => page.getByTestId("parents-list");
const invite = (page: Page) => page.getByTestId("parents-invite");

/** O'quvchi raqamini ulashgan; ota-onalar berilsa, bazada ulanadi */
async function openParents(page: Page, parents: { name: string; status: "PENDING" | "APPROVED" | "REJECTED"; rejectReason?: string }[] = []): Promise<TgUser> {
  const user = await signUpStudent(page, "Dilnoza");
  const where = { telegramId: BigInt(user.id) };
  await prisma.user.update({ where, data: { phone: `+99890${String(user.id).slice(-7)}` } });
  const student = await prisma.studentProfile.findFirstOrThrow({ where: { user: where }, select: { id: true } });
  for (const [i, p] of parents.entries()) {
    const [firstName = "", lastName] = p.name.split(" ");
    await prisma.user.create({
      data: {
        // Teardown shu oraliqdagi foydalanuvchilarni o'chiradi (telegram.ts)
        telegramId: BigInt(8_000_000_000 + ((user.id + i + 1) % 900_000_000)),
        firstName,
        lastName,
        role: "PARENT",
        parentLinks: { create: { studentId: student.id, status: p.status, rejectReason: p.rejectReason } },
      },
    });
  }
  await openAsTelegram(page, user, "/parents");
  await page.getByTestId("parents-page").waitFor();
  return user;
}

/** Ekrandagi ko'rinishni (skrinshotni) jsQR bilan o'qish. Sahifaning o'zida: millionlab piksel testga ko'chirilmaydi */
async function readQr(page: Page, area: Locator): Promise<string | undefined> {
  const png = (await area.screenshot()).toString("base64");
  await page.addScriptTag({ path: require.resolve("jsqr") });
  return page.evaluate(async (src) => {
    const img = new Image();
    img.src = `data:image/png;base64,${src}`;
    await img.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height });
    const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
    ctx.drawImage(img, 0, 0);
    const read = (window as unknown as { jsQR: typeof jsQR }).jsQR;
    // Teskari rangni o'qimaydigan kameradagidek: faqat oq fondagi qora kod
    return read(ctx.getImageData(0, 0, img.width, img.height).data, img.width, img.height, { inversionAttempts: "dontInvert" })?.data;
  }, png);
}

for (const width of [320, 390]) {
  test(`${width}px: Telegram, nusxa va QR bitta havola; QR yorug' va tungi rejimda o'qiladi, tashqariga so'rov yo'q`, async ({ page }) => {
    const outside: string[] = [];
    page.on("request", (r) => {
      if (/^https?:/.test(r.url()) && !/^https?:\/\/(127\.0\.0\.1|localhost)[:/]/.test(r.url())) outside.push(r.url());
    });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: async (t: string) => void ((window as unknown as { __copied: string }).__copied = t) },
        configurable: true,
      });
    });
    await page.setViewportSize({ width, height: 844 });
    await openParents(page);
    await expect(invite(page)).toContainText("Ota-onangizni ulang");
    await expect(list(page)).toHaveCount(0);

    await invite(page).getByRole("button", { name: "Havolani nusxalash" }).click();
    await expect(invite(page).getByRole("button", { name: "Nusxalandi" })).toBeVisible();
    const link = await page.evaluate(() => (window as unknown as { __copied: string }).__copied);
    expect(link).toMatch(/^https:\/\/t\.me\/\w+\?start=p_\w+$/);
    await invite(page).getByRole("button", { name: "Telegramʼda yuborish" }).click();
    const share = await page.evaluate(() => (window as unknown as { __openedLink: string }).__openedLink);
    expect(new URL(share).searchParams.get("url")).toBe(link);

    for (const scheme of ["light", "dark"]) {
      await page.evaluate((s) => (document.documentElement.dataset.scheme = s), scheme);
      expect(await readQr(page, invite(page)), scheme).toBe(link);
      expect(await overflowX(page)).toBeLessThanOrEqual(0);
      await shot(page, "ota-onam", `${width}-${scheme}`);
    }
    // Tugma yozuvi bir qatorda
    for (const b of await invite(page).getByRole("button").all()) expect((await b.boundingBox())?.height).toBeLessThanOrEqual(52);
    expect(outside).toEqual([]);
  });
}

test("ulanganlar tepada; rad etilgan sababi bilan, yana bir kishi uchun joy bor", async ({ page }) => {
  await openParents(page, [
    { name: "Nargiza Allayarova", status: "APPROVED" },
    { name: "Notanish Odam", status: "REJECTED", rejectReason: "Raqam oʻquvchiniki" },
  ]);
  await expect(list(page).getByRole("listitem")).toHaveText([/^NANargiza AllayarovaTasdiqlangan$/, /^NONotanish OdamSabab: Raqam oʻquvchinikiRad etilgan$/]);
  await expect(invite(page)).toContainText("Yana bir kishini ulash");
  await expect(page.getByTestId("parents-phone")).toHaveCount(0);
  // Harflar doirasi qator o'rtasida
  const off = await list(page)
    .getByRole("listitem")
    .first()
    .evaluate((li) => {
      const mid = (el: Element) => el.getBoundingClientRect().top + el.getBoundingClientRect().height / 2;
      return Math.abs(mid(li) - mid(li.querySelector('[class*="rounded-full"]') ?? li));
    });
  expect(off).toBeLessThanOrEqual(1);
  const top = (l: Locator) => l.evaluate((el) => el.getBoundingClientRect().top);
  expect(await top(list(page))).toBeLessThan(await top(invite(page)));
});

test("ikki kishi ulangan: taklif chiqmaydi", async ({ page }) => {
  await openParents(page, [
    { name: "Nargiza Allayarova", status: "APPROVED" },
    { name: "Baxtiyor Allayarov", status: "PENDING" },
  ]);
  await expect(list(page)).toContainText("Kutilmoqda");
  await expect(invite(page)).toHaveCount(0);
});

test("raqami yo'q o'quvchi: avval raqam qadami, ulashgach taklif o'zi chiqadi", async ({ page }) => {
  const user = await signUpStudent(page, "Raqamsiz", "/parents");
  await expect(page.getByTestId("parents-phone")).toBeVisible();
  await expect(invite(page)).toHaveCount(0);
  await page.evaluate(() => {
    const app = window.Telegram?.WebApp as unknown as { requestContact: (cb: (ok: boolean) => void) => void };
    app.requestContact = (cb) => cb(true);
  });
  await page.getByRole("button", { name: "Raqamni ulashish" }).click();
  await expect(page.getByTestId("parents-phone")).toContainText("oʻzi yangilanadi");
  await prisma.user.update({ where: { telegramId: BigInt(user.id) }, data: { phone: `+99890${String(user.id).slice(-7)}` } });
  await expect(invite(page)).toBeVisible({ timeout: 10_000 });
  const me = await page.waitForResponse((r) => new URL(r.url()).pathname === "/api/me");
  expect(((await me.json()) as Me).phone).toBeTruthy();
});
