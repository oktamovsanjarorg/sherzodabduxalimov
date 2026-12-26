import { expect, test, type Page } from "@playwright/test";
import type { BillingView, ChildDetail } from "@onatili/shared";
import { boxOf, overflowX, shot, sizedPage } from "./app";
import { DILNOZA, openAsParent, prisma } from "./parent";

// Ota-ona ilovasi, toʻlov: «Farzandim» tepasidagi eslatma va «Toʻlov» sahifasi (hisob API da: apps/api/test/child-view.e2e.test.ts)

test.afterAll(() => prisma.$disconnect());

type Offline = NonNullable<ChildDetail["payments"]["offline"]>;
const HISTORY: Offline["history"] = [
  { start: "2026-11-10", end: "2026-12-10", amountUzs: 350000, paidOn: "2026-11-10" },
  { start: "2026-10-11", end: "2026-11-10", amountUzs: 100000, paidOn: "2026-10-11" },
  { start: "2026-09-11", end: "2026-10-11", amountUzs: 350000, paidOn: "2026-09-11" },
];
const child = (id: string, name: string, offline: Partial<Offline>): ChildDetail => ({
  ...DILNOZA,
  id,
  name,
  payments: {
    offline: { feeUzs: 350000, coveredUntil: "2026-12-10", overdueDays: 8, level: "overdue", history: HISTORY, ...offline },
    subscription: null,
  },
});
const SARDOR = child("sardor", "Sardor Rahimov", {});
const MALIKA = child("malika", "Malika Rahimova", { coveredUntil: "2027-01-10", overdueDays: null, level: "none" });
const CARD = { number: "8600000000000000", holder: "Namuna Namunaviy", note: null };

const billing = (page: Page, card: BillingView["card"]) =>
  page.route("**/api/billing", (r) => r.fulfill({ json: { plans: [], card, subscription: null, pending: null, history: [], offline: null } }));
const note = (page: Page) => page.getByTestId("child-payment");
const go = (page: Page, to: string) =>
  page.evaluate((url) => {
    history.pushState(null, "", url);
    dispatchEvent(new PopStateEvent("popstate"));
  }, to);

test("ikki farzand: eslatma faqat kechikkanida, karta sahifasi shu farzandniki", async ({ page }) => {
  await billing(page, CARD);
  await openAsParent(page, [SARDOR, MALIKA]);
  await expect(note(page)).toContainText("350 000 soʻm toʻlashingiz kerak");
  await expect(note(page)).toContainText("Toʻlov muddati 10-dekabrda tugagan");
  await note(page).getByRole("button", { name: "Karta raqamini koʻrish" }).click();
  const pay = page.getByTestId("child-payment-page");
  await expect(pay.getByText("Sardor Rahimov, oyiga 350 000 soʻm")).toBeVisible();
  await expect(pay.getByTestId("child-pay-status")).toContainText("Toʻlov muddati 10-dekabrda tugagan");
  await expect(pay.getByTestId("pay-card")).toContainText("Oʻtkazgach, chek rasmini Telegramdagi botga yuboring. Darsda naqd toʻlasangiz ham boʻladi.");
  await expect(pay.getByTestId("pay-history").getByRole("listitem")).toHaveText([
    "10-noyabr – 10-dekabr10-noyabr kuni toʻlangan350 000 soʻm",
    "11-oktabr – 10-noyabr11-oktabr kuni toʻlangan100 000 soʻm",
    "11-sentabr – 11-oktabr11-sentabr kuni toʻlangan350 000 soʻm",
  ]);
  // «Ustozga yozish» tarixdan pastda
  const write = pay.getByRole("button", { name: "Ustozga yozish" });
  expect((await boxOf(write)).y).toBeGreaterThan((await boxOf(pay.getByTestId("pay-history"))).y);

  await page.goBack();
  await page
    .getByRole("radio", { name: "Malika" })
    .or(page.getByRole("button", { name: "Malika" }))
    .first()
    .click();
  await expect(page.getByRole("heading", { name: "Malika", exact: true })).toBeVisible();
  await expect(note(page)).toHaveText(/Toʻlov 10-yanvargacha toʻlangan/);
  await expect(page.getByText("toʻlashingiz kerak")).toHaveCount(0);
  await note(page).getByRole("button").click();
  await expect(pay.getByTestId("child-pay-status")).toHaveText("Toʻlov 10-yanvargacha toʻlangan");
});

test("muhlat ichida sariq; hech toʻlamagan va bepul oʻquvchida qarz deyilmaydi", async ({ page }) => {
  await billing(page, CARD);
  const due = child("due", "Diyor A", { coveredUntil: "2026-12-16", overdueDays: null, level: "due" });
  const never = child("never", "Nodir A", { coveredUntil: null, overdueDays: null, level: "none", history: [] });
  const free = child("free", "Feruza A", { feeUzs: 0, coveredUntil: null, overdueDays: null, level: "none", history: [] });
  await openAsParent(page, [due, never, free]);
  await expect(note(page)).toHaveAttribute("data-level", "due");
  await expect(note(page)).toContainText("Toʻlov muddati 16-dekabrda tugagan");
  const pick = (name: string) => page.getByRole("radio", { name }).or(page.getByRole("button", { name })).first().click();
  await pick("Nodir");
  await expect(note(page)).toContainText("Toʻlov hali kiritilmagan");
  await pick("Feruza");
  await expect(note(page)).toContainText("Bepul oʻqiydi");
  await note(page).getByRole("button").click();
  await expect(page.getByTestId("child-pay-status")).toContainText("Oylik toʻlov yoʻq");
  await expect(page.getByTestId("pay-card")).toHaveCount(0);
});

test("karta kiritilmagan: nima qilish yozilgan; karta yuklanmasa «kiritilmagan» deyilmaydi", async ({ page }) => {
  await billing(page, null);
  await openAsParent(page, [SARDOR], { path: "/tolov" });
  await expect(page.getByTestId("pay-no-card")).toContainText("Darsda naqd toʻlang yoki ustozdan soʻrang.");
  await expect(page.getByRole("button", { name: "Ustozga yozish" })).toHaveCount(1);
  await page.route("**/api/billing", (r) => r.fulfill({ status: 500, json: { message: "x" } }));
  await page.reload();
  await expect(page.getByText("Karta raqami yuklanmadi")).toBeVisible();
  await expect(page.getByTestId("pay-no-card")).toHaveCount(0);
});

test("tor va keng telefonlar, yorugʻ va tungi: «Nusxalash» kartadan chiqmaydi", async ({ browser }) => {
  for (const width of [320, 360, 375, 393, 412, 430]) {
    const page = await sizedPage(browser, { width, height: 800, deviceScaleFactor: 2 });
    await billing(page, CARD);
    await openAsParent(page, [SARDOR, MALIKA]);
    for (const [name, to] of [
      ["farzandim", "/"],
      ["tolov", "/tolov"],
    ] as const) {
      await go(page, to);
      await page.getByTestId(name === "tolov" ? "pay-card" : "child-payment").waitFor();
      for (const scheme of ["light", "dark"]) {
        await page.evaluate((s) => (document.documentElement.dataset.scheme = s), scheme);
        expect(await overflowX(page), `${name} ${width} ${scheme}`).toBeLessThanOrEqual(0);
        await shot(page, "ota-tolov", `${test.info().project.name}-${name}-${width}-${scheme}`);
      }
    }
    const card = await boxOf(page.getByTestId("pay-card"));
    const copy = await boxOf(page.getByRole("button", { name: "Nusxalash" }));
    expect(copy.x + copy.width, `Nusxalash ${width}`).toBeLessThanOrEqual(card.x + card.width - 12);
    await page.context().close();
  }
});

test("oyning bir qismi toʻlangan: ota-ona qancha qolganini tepada va toʻlov sahifasida koʻradi", async ({ page }) => {
  await billing(page, CARD);
  const history = [{ start: "2026-12-11", end: "2027-01-10", amountUzs: 200000, paidOn: "2026-12-11", restUzs: 150000 }, ...HISTORY];
  await openAsParent(page, [child("qisman", "Farruh Xolmatov", { coveredUntil: "2027-01-10", overdueDays: null, level: "none", restUzs: 150000, history })]);
  await expect(note(page)).toContainText("Yana 150 000 soʻm qoldi");
  await shot(page, "qisman", `${test.info().project.name}-ota-ona-1`);
  await note(page).getByRole("button", { name: "Karta raqamini koʻrish" }).click();
  await expect(page.getByTestId("child-pay-status")).toContainText("Yana 150 000 soʻm qoldi");
  await expect(page.getByTestId("pay-history").getByRole("listitem").first()).toContainText("Yana 150 000 soʻm qoldi");
  for (const width of [320, 360, 393, 430]) {
    await page.setViewportSize({ width, height: 780 });
    expect(await overflowX(page)).toBeLessThanOrEqual(0);
    await shot(page, "qisman", `${test.info().project.name}-ota-ona-${width}`);
  }
});
