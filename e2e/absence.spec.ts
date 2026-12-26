import { expect, test, type Browser, type Page } from "@playwright/test";
import { tashkentToday, type AdminStudent, type AttendanceDay, type AttendanceSaveInput } from "@onatili/shared";
import { signInitData } from "@onatili/shared/server";
import { E2E_OWNER } from "../playwright.config";
import { overflowX } from "./app";
import { linkChild, newParent, prisma } from "./parent";
import { newTgId, openAsTelegram } from "./telegram";

// «Nega kelmadi?»: ota-ona/o'quvchi oldindan aytadi (haqiqiy API), ustoz davomatida sababi ko'rinadi.
// Savolning o'zi (vaqti, javobi) apps/api/test/absence.e2e.test.ts da.

test.afterAll(() => prisma.$disconnect());

const WIDTHS = [320, 360, 375, 393, 412, 430];
const shot = (page: Page, name: string) => page.screenshot({ path: `e2e/.results/absence/${test.info().project.name}-${name}.png` });

/** Hamma telefon kengligida yonga surilmaydi va tugmalar ekrandan chiqmaydi */
async function fits(page: Page, name: string) {
  const size = page.viewportSize();
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 740 });
    expect(await overflowX(page), `${name}, ${width}`).toBeLessThanOrEqual(0);
    const out = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("button, input")]
        .filter((b) => b.offsetParent && (b.getBoundingClientRect().right > innerWidth + 1 || b.getBoundingClientRect().left < -1))
        .map((b) => b.textContent),
    );
    expect(out, `${name}, ${width}`).toEqual([]);
    await shot(page, `${name}-${width}`);
  }
  if (size) await page.setViewportSize(size);
}

test("ota-ona: oldindan aytadi, bekor qiladi", async ({ page }) => {
  const parent = await newParent();
  const child = await linkChild(parent, { firstName: "Dilnoza", lastName: "Allayarova", group: "Oldindan", grades: [null] });
  await prisma.group.updateMany({ where: { name: child.groupName }, data: { schedule: "Har kuni 23:59" } });
  await openAsTelegram(page, parent);
  const card = page.getByTestId("absence");
  await card.getByRole("button", { name: /Darsga kela olmaydimi\?/ }).click();
  const sheet = page.getByRole("dialog", { name: "Dilnoza darsga kela olmaydi" });
  await expect(sheet.getByRole("radiogroup", { name: "Qaysi kuni" }).getByRole("radio").first()).toHaveAttribute("aria-checked", "true");
  await sheet.getByRole("radio", { name: "Boshqa" }).click();
  const send = sheet.getByRole("button", { name: "Ustozga aytish" });
  await expect(send).toBeDisabled();
  await sheet.getByLabel("Sababini yozing").fill("toʻyga ketamiz");
  await fits(page, "ota-ona-oyna");
  // Klaviatura ochiq: maydon va tugma koʻrinib turadi
  const size = page.viewportSize();
  await page.setViewportSize({ width: 375, height: 400 });
  await sheet.getByLabel("Sababini yozing").blur();
  await sheet.getByLabel("Sababini yozing").focus();
  await expect(sheet.getByLabel("Sababini yozing")).toBeInViewport({ ratio: 1 });
  await send.scrollIntoViewIfNeeded();
  await expect(send).toBeInViewport({ ratio: 0.95 });
  await shot(page, "ota-ona-klaviatura");
  if (size) await page.setViewportSize(size);
  await send.click();
  await expect(sheet).toHaveCount(0);
  await expect(card).toContainText("Kelmaydi. Toʻyga ketamiz");
  const saved = await prisma.absenceNotice.findFirstOrThrow({ where: { studentId: child.studentId } });
  expect(saved).toMatchObject({ kind: "OTHER", text: "toʻyga ketamiz", by: "MOTHER" });
  await fits(page, "ota-ona");
  await page.evaluate(() => document.documentElement.setAttribute("data-scheme", "dark"));
  await shot(page, "ota-ona-qorongʻi");
  await card.getByRole("button", { name: "Bekor qilish" }).click();
  await expect(card).not.toContainText("Kelmaydi.");
  expect(await prisma.absenceNotice.count({ where: { studentId: child.studentId } })).toBe(0);
});

test("o'quvchi: «Bugun»da oldindan aytadi", async ({ page }) => {
  const parent = await newParent();
  const child = await linkChild(parent, { firstName: "Jasur", lastName: "Aliyev", group: "Oldindan", grades: [null] });
  await prisma.group.updateMany({ where: { name: child.groupName }, data: { schedule: "Har kuni 23:59" } });
  const sp = await prisma.studentProfile.update({
    where: { id: child.studentId },
    data: { acceptedAt: new Date() },
    select: { user: { select: { id: true, telegramId: true } } },
  });
  await prisma.user.update({ where: { id: sp.user.id }, data: { phone: "+998900000011" } });
  await openAsTelegram(page, { id: Number(sp.user.telegramId), first_name: "Jasur" });
  const card = page.getByTestId("absence");
  await card.getByRole("button", { name: /Darsga kela olmaysizmi\?/ }).click();
  const sheet = page.getByRole("dialog", { name: "Darsga kela olmayman" });
  await sheet.getByRole("radio", { name: "Kasal" }).click();
  await sheet.getByRole("button", { name: "Ustozga aytish" }).click();
  await expect(card).toContainText("Kelmaysiz. Kasal");
  await card.scrollIntoViewIfNeeded();
  await fits(page, "oquvchi");
});

// ---------------- Ustoz ----------------

const DATE = tashkentToday();
const NAMES = ["Allayarova Dilnoza", "Berdiyev Islom", "Gʻaniyeva Shahzoda", "Rahimov Sardor", "Sobirova Madina", "Tursunova Malika", "Yusupov Azizbek"];
const student = (name: string, i: number): AdminStudent => ({
  userId: `u${i}`,
  studentId: `s${i}`,
  name,
  username: null,
  phone: null,
  groupId: "g1",
  groupName: "Du-Chor-Ju 14:00",
  parents: [{ linkId: `l${i}`, status: "APPROVED", name: "Ona", username: null, phone: null, relation: "ona" }],
});
type Row = AttendanceDay["rows"][number];
const row = (i: number, r: Partial<Row>): Row => ({
  student: student(NAMES[i] ?? "", i),
  status: null,
  grade: null,
  note: null,
  reason: null,
  notifiedAt: null,
  ...r,
});
const SAVED = [
  row(0, { status: "PRESENT", grade: 5 }),
  row(1, { status: "PRESENT", grade: 4, note: "Uy vazifasi chala" }),
  row(2, { status: "PRESENT" }),
  row(3, { status: "EXCUSED", reason: { kind: "OTHER", text: "shamollab qoldi", by: "MOTHER" } }),
  row(4, { status: "ABSENT" }),
  row(5, { status: "ABSENT", reason: { kind: "SICK", text: null, by: "MOTHER" } }),
  row(6, { status: "ABSENT", reason: { kind: "OTHER", text: "buvisini koʻrgani viloyatga ketgan, ertaga kechqurun qaytadi", by: "FATHER" } }),
].map((r) => ({ ...r, notifiedAt: r.status === "ABSENT" ? null : `${DATE}T10:00:00.000Z` }));

async function openDay(browser: Browser, rows: Row[]) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, extraHTTPHeaders: { "x-real-ip": "10.8.7.8" } });
  const page = await ctx.newPage();
  const user = JSON.stringify({ id: newTgId(), first_name: "Ustoz", username: E2E_OWNER });
  const initData = signInitData({ auth_date: String(Math.floor(Date.now() / 1000)), user }, process.env.BOT_TOKEN ?? "");
  const res = await fetch("http://127.0.0.1:4100/api/auth/telegram", {
    method: "POST",
    headers: { "content-type": "application/json", "x-real-ip": "10.8.7.8" },
    body: JSON.stringify({ initData, admin: true }),
  });
  const session = JSON.stringify({ ...(await res.json()), expiresAt: Date.now() + 864e5 });
  await page.addInitScript(`sessionStorage.setItem("onatili-admin-session", ${JSON.stringify(session)});`);
  await page.route(/telegram\.org/, (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: "" }));
  const group = { id: "g1", name: "Du-Chor-Ju 14:00", schedule: null, isActive: true, studentCount: rows.length };
  await page.route("**/api/admin/groups", (r) => r.fulfill({ json: [group] }));
  await page.route(/\/groups\/g1\/attendance\?date=/, (r) => r.fulfill({ json: { date: DATE, group, rows } satisfies AttendanceDay }));
  const calls = { saved: null as AttendanceSaveInput | null };
  await page.route(/\/groups\/g1\/attendance$/, (r) => {
    calls.saved = r.request().postDataJSON() as AttendanceSaveInput;
    return r.fulfill({ json: { saved: rows.length, changed: rows.length } });
  });
  await page.route(/\/attendance\/notify$/, (r) => r.fulfill({ json: { notified: 6, students: 6, withoutParent: 0, asking: 1 } }));
  await page.goto("http://127.0.0.1:5181/admin/davomat");
  return { ctx, page, calls };
}
const line = (page: Page, i: number) => page.getByRole("listitem").filter({ hasText: NAMES[i] });

test("ustoz: kelmaganning ismi tagida sababi, yozadigan joy yo'q", async ({ browser }) => {
  const { ctx, page } = await openDay(browser, SAVED);
  await expect(line(page, 3)).toContainText("Sababli, oldindan aytilgan: Shamollab qoldi", { timeout: 30_000 });
  await expect(line(page, 4)).toContainText("Sababi aytilmagan");
  await expect(line(page, 5)).toContainText("Kasal, onasi aytdi");
  await expect(line(page, 6)).toContainText("Buvisini koʻrgani viloyatga ketgan");
  await expect(line(page, 5).getByRole("button", { name: /baho va izoh/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Saqlangan" })).toBeDisabled();
  await line(page, 0).evaluate((el) => el.scrollIntoView({ block: "start" }));
  await fits(page, "ustoz");
  await ctx.close();
});

test("ustoz: oldindan aytgan o'quvchi o'zi «Sababli», adashib bosilgani asliga qaytadi", async ({ browser }) => {
  const rows = NAMES.map((_, i) => row(i, i === 3 ? { reason: { kind: "SICK", text: null, by: "MOTHER" } } : {}));
  const { ctx, page, calls } = await openDay(browser, rows);
  await expect(line(page, 3)).toContainText("Sababli, oldindan aytilgan: kasal", { timeout: 30_000 });
  await expect(page.getByText("6 keldi")).toBeVisible();
  await line(page, 4).getByRole("button", { name: "Kelmadi" }).click();
  await expect(line(page, 4)).toContainText("Sababi aytilmagan");
  await line(page, 5).getByRole("button", { name: "Kelmadi" }).click();
  await line(page, 5).getByRole("button", { name: "Keldi" }).click();
  await page.getByRole("button", { name: "Saqlash va 7 ota-onaga yuborish" }).click();
  await expect(page.getByTestId("att-done")).toContainText("1 kelmaganning sababini bot");
  const status = (i: number) => calls.saved?.items.find((x) => x.studentId === `s${i}`)?.status;
  expect([3, 4, 5].map(status)).toEqual(["ABSENT", "ABSENT", "PRESENT"]);
  await fits(page, "ustoz-yakun");
  await ctx.close();
});
