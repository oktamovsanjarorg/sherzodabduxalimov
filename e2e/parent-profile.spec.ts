import { expect, test, type Page } from "@playwright/test";
import type { ChildDetail } from "@onatili/shared";
import { APP_SIZES, overflowX, shot, sizedPage } from "./app";
import { aiEssay, DILNOZA, linkChild, newParent, openAsParent, prisma, records } from "./parent";
import { newTgId, openAsTelegram } from "./telegram";
import { E2E_OWNER } from "../playwright.config";

// R-07b: ikki farzand, ota-ona profili (maket ilova-15) va ustoz tasdig'i kutilayotgan holat (ilova-14, uchinchi holat).

test.afterAll(() => prisma.$disconnect());

const YESTERDAY = "2026-12-17";
/** Maket ilova-15: ikkinchi farzand, kecha darsda bo'lgan, ustoz hali esse baholamagan */
const SARDOR: ChildDetail = {
  ...DILNOZA,
  id: "child-sardor",
  name: "Sardor Allayarov",
  groupName: "Se-Pay-Shan 16:00",
  schedule: "Se-Pay-Shan 16:00",
  lesson: {
    when: "last",
    date: YESTERDAY,
    tone: "good",
    text: "Oxirgi darsga keldi, baho 4",
    note: "uy vazifasi chala",
    monthText: "Dekabrda 7 ta darsdan 6 tasiga kelgan",
  },
  attendance: { month: { came: 6, total: 7, late: 0, absent: 1, avgGrade: 4.3 }, records: records([4, 5, 0, 4, 5, 4, 4], YESTERDAY) },
  essays: [aiEssay("ai-2", 14.5, "2026-12-16"), aiEssay("ai-1", 13, "2026-12-10")],
  tests: [],
  payments: { offline: { feeUzs: 350000, coveredUntil: "2027-01-09", overdueDays: null, history: [] }, subscription: null },
};

const path = (page: Page) => new URL(page.url()).pathname;
const chips = (page: Page) => page.getByRole("radiogroup", { name: "Farzand" });
const nav = (page: Page) => page.getByRole("navigation", { name: "Asosiy menyu" });

test("ikki farzand: tepada tanlov, tanlangani qayta ochilganda ham saqlanadi", async ({ page }) => {
  const parent = await openAsParent(page, [DILNOZA, SARDOR]);
  await expect(chips(page).getByRole("radio")).toHaveText(["Dilnoza", "Sardor"]);
  await expect(page.getByRole("heading", { name: "Dilnoza", exact: true })).toBeVisible();
  await chips(page).getByRole("radio", { name: "Sardor" }).click();
  await expect(page.getByRole("heading", { name: "Sardor", exact: true })).toBeVisible();
  await expect(page.getByText("Se-Pay-Shan 16:00 guruhi")).toBeVisible();
  const hero = page.getByTestId("child-lesson");
  await expect(hero).toContainText("Kecha, payshanba");
  await expect(hero).toContainText("Oxirgi darsga keldi, baho 4");
  await expect(hero).toContainText("Ustoz izohi: uy vazifasi chala");
  await expect(page.getByTestId("child-essay")).toContainText("Hali ustoz baholagan esse yoʻq. Sardor AI ga 2 ta esse yuborgan: taxminiy ball 13 va 14,5.");
  await expect(page.getByTestId("child-payment")).toContainText("Toʻlov 9-yanvargacha toʻlangan");
  // Ichki sahifa ham tanlangan farzandniki
  await hero.getByRole("button", { name: "Davomatni ochish" }).click();
  await expect(page.getByTestId("child-attendance")).toContainText("Sardor Allayarov");
  await openAsTelegram(page, parent);
  await expect(chips(page).getByRole("radio", { name: "Sardor" })).toHaveAttribute("aria-checked", "true");
});

test("bitta farzand: tanlov chiqmaydi", async ({ page }) => {
  await openAsParent(page, [DILNOZA]);
  await expect(page.getByTestId("child-today")).toBeVisible();
  await expect(chips(page)).toHaveCount(0);
});

test("profil: ism, farzandlar, xabarlar va yashirilgan telefon; farzand bosilsa o'sha ochiladi", async ({ page }) => {
  await openAsParent(page, [DILNOZA, SARDOR], { path: "/profil" });
  const profile = page.getByTestId("parent-profile");
  await expect(profile.getByRole("heading", { name: "Malika Allayarova" })).toBeVisible();
  await expect(profile.locator("header")).toContainText("MA");
  await expect(profile.locator("header")).toContainText("Ota-ona");
  const kids = page.getByTestId("profile-children").getByRole("listitem");
  await expect(kids).toHaveText([/Dilnoza Allayarova.*Du-Chor-Ju 14:00 guruhi/, /Sardor Allayarov.*Se-Pay-Shan 16:00 guruhi/]);
  const account = page.getByTestId("profile-account");
  await expect(account).toContainText("Davomat, natija va toʻlov haqida botda keladi");
  // Raqamning o'rtasi ko'rinmaydi
  await expect(account).toContainText(/\+998 91 ••• \d\d \d\d/);
  await expect(nav(page).getByRole("button", { name: "Profil" })).toHaveAttribute("aria-current", "page");
  await kids.nth(1).getByRole("button").click();
  await expect.poll(() => path(page)).toBe("/");
  await expect(page.getByRole("heading", { name: "Sardor", exact: true })).toBeVisible();
});

test("haqiqiy API: ustoz tasdig'i kutilmoqda, tasdiqlangach farzand sahifasi ochiladi", async ({ page }) => {
  const parent = await newParent();
  const child = await linkChild(parent, { firstName: "Dilnoza", lastName: "Allayarova", group: "kutish", status: "PENDING", grades: [5] });
  await openAsTelegram(page, parent);
  await expect(page.getByRole("heading", { name: "Xush kelibsiz" })).toBeVisible();
  const pending = page.getByTestId("child-pending");
  await expect(pending).toContainText("Ustoz sizga qoʻngʻiroq qiladi");
  await expect(pending).toContainText("Dilnoza Allayarovaning ota-onasi ekaningizni tasdiqlash uchun. Odatda 1 kun ichida.");
  await expect(page.getByTestId("child-home").getByRole("listitem")).toHaveText([/Har darsdan keyin/, /Esse va sinov natijalari/, /Toʻlov holati/]);
  await expect(page.getByTestId("child-today")).toHaveCount(0);
  await expect(nav(page).getByRole("button")).toHaveText(["Farzandim", "Ustozga yozish", "Profil"]);
  // Profilda ham kutilayotgani yozilgan
  await nav(page).getByRole("button", { name: "Profil" }).click();
  await expect(page.getByTestId("profile-children")).toContainText("Ustoz tasdigʻi kutilmoqda");
  await page.goBack();
  await page.getByTestId("child-home").getByRole("button", { name: "Ustozga yozish" }).click();
  await expect.poll(() => path(page)).toBe("/chat");

  await prisma.parentLink.updateMany({ where: { studentId: child.studentId }, data: { status: "APPROVED" } });
  await openAsTelegram(page, parent);
  await expect(page.getByRole("heading", { name: "Dilnoza", exact: true })).toBeVisible();
  await expect(page.getByTestId("child-lesson")).toContainText("Darsga keldi, baho 5");
});

test("haqiqiy API: farzand ulanmagan — nima qilish kerakligi yozilgan", async ({ page }) => {
  await openAsTelegram(page, await newParent("Yolgʻiz", "Ota"));
  await expect(page.getByTestId("child-home")).toContainText("Hali farzand ulanmagan");
  await expect(page.getByTestId("child-home")).toContainText("«Profil» boʻlimidan sizga havola yuboradi");
  await nav(page).getByRole("button", { name: "Profil" }).click();
  await expect(page.getByTestId("profile-children")).toContainText("Hali farzand ulanmagan.");
});

test("haqiqiy API: xodim «ota-ona ko'rinishi»da o'quvchini qidirib ochadi", async ({ page }) => {
  const other = await newParent("Boshqa", "Ona");
  const child = await linkChild(other, { firstName: "Qidiruvbek", lastName: "Sinovov", group: "qidiruv", grades: [4] });
  await openAsTelegram(page, { id: newTgId(), first_name: "Ustoz", username: E2E_OWNER }, "/?view=parent");
  const search = page.getByTestId("child-preview");
  await expect(page.getByTestId("child-home")).toContainText("Oʻquvchini tanlang");
  await search.getByRole("searchbox").fill("Qidiruvbek");
  await search.getByRole("button", { name: /Qidiruvbek Sinovov/ }).click();
  await expect(page.getByRole("heading", { name: "Qidiruvbek", exact: true })).toBeVisible();
  await expect(page.getByText(`${child.groupName} guruhi`).first()).toBeVisible();
  await expect(page.getByTestId("child-lesson")).toContainText("Darsga keldi, baho 4");
});

for (const size of APP_SIZES) {
  test(`Ota-ona ${size.name}px: ikki farzand, profil, kutish holati; hech narsa chetdan chiqmaydi`, async ({ browser }) => {
    const two = await sizedPage(browser, size);
    await openAsParent(two, [DILNOZA, SARDOR]);
    await chips(two).getByRole("radio", { name: "Sardor" }).click();
    await two.getByTestId("child-today").waitFor();
    await two.waitForLoadState("networkidle");
    expect(await overflowX(two)).toBeLessThanOrEqual(0);
    await shot(two, "r07b", `ikki-farzand-${size.name}`);
    await nav(two).getByRole("button", { name: "Profil" }).click();
    await two.getByTestId("profile-children").getByRole("listitem").first().waitFor();
    expect(await overflowX(two)).toBeLessThanOrEqual(0);
    await shot(two, "r07b", `profil-${size.name}`);
    await two.context().close();

    const wait = await sizedPage(browser, size);
    await openAsParent(wait, [DILNOZA], { status: "PENDING" });
    await wait.getByTestId("child-pending").waitFor();
    expect(await overflowX(wait)).toBeLessThanOrEqual(0);
    await shot(wait, "r07b", `kutish-${size.name}`);
    await wait.context().close();
  });
}
