import {
  type AdminGroup,
  type ChatReceiptView,
  defaultPeriodEnd,
  type OfflineLedger,
  type OfflineLedgerRow,
  type ReceiptLine,
  type ReceiptStudent,
} from "@onatili/shared";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { overflowX } from "./app";
import { goTo, openPanel, settle } from "./panel";

// Toʻlovlar tepasidagi botdan kelgan chek (tolov-3, tasdiqlangan rasm 2026-12-26). Yozish qoidalari: apps/api/test/chat-receipt.e2e.test.ts

const GROUP: AdminGroup = { id: "g1", name: "Du-Chor-Ju 9:00", schedule: null, isActive: true, studentCount: 4 };
const kid = (studentId: string, name: string, start: string, over: Partial<ReceiptStudent> = {}): ReceiptStudent => ({
  studentId,
  name,
  firstName: name.split(" ")[0] ?? name,
  groupName: GROUP.name,
  owes: false,
  dues: [{ kind: "PERIOD", month: start.slice(0, 7), start, end: defaultPeriodEnd(start), amountUzs: 500_000 }],
  ...over,
});
const receipt = (id: string, name: string, over: Partial<ChatReceiptView> = {}): ChatReceiptView => ({
  id,
  status: "PENDING",
  sentAt: new Date().toISOString(),
  from: { userId: `u-${id}`, name, note: null },
  text: null,
  photos: 1,
  students: [],
  payments: [],
  reviewedBy: null,
  ...over,
});
const two = () =>
  receipt("two", "Nargiza Allayarova", {
    from: { userId: "u1", name: "Nargiza Allayarova", note: "2 oʻquvchining onasi" },
    students: [kid("s1", "Dilnoza Allayarova", "2026-12-08", { owes: true }), kid("s2", "Feruza Allayarova", "2027-01-08")],
  });
const partial = () => {
  const s = kid("s3", "Shahnozaxon Abdurahmonova-Toʻxtamurodova", "2027-01-08", { owes: true });
  const rest = { kind: "REST" as const, month: "2026-12", start: "2026-12-08", end: "2027-01-07", amountUzs: 200_000 };
  return receipt("one", "Muhammadsodiq Abdurahmonov-Toʻxtamurodov", {
    from: { userId: "u2", name: "Muhammadsodiq Abdurahmonov-Toʻxtamurodov", note: "Shahnozaxonning otasi" },
    text: "Assalomu alaykum, qolgan pulni oʻtkazdim, tekshirib koʻring",
    students: [{ ...s, dues: [rest, ...s.dues] }],
  });
};
const alien = () => receipt("alien", "Zafar", { from: { userId: "u3", name: "Zafar", note: "Lolaning otasi" } });

const PHOTO = `<svg xmlns="http://www.w3.org/2000/svg" width="272" height="372"><rect width="272" height="372" fill="#f3f4fb"/><circle cx="136" cy="66" r="34" fill="#2f7d5b"/><path d="M120 66l12 12 22-24" stroke="#fff" stroke-width="7" fill="none"/><g font-family="sans-serif" fill="#111"><text x="136" y="146" font-size="30" font-weight="700" text-anchor="middle">500 000 soʻm</text><text x="24" y="220" font-size="24">Karta •• 0000</text><text x="24" y="288" font-size="24">26.12.2026</text></g></svg>`;

const debtor = (id: string, name: string) =>
  ({
    studentId: id,
    name,
    username: null,
    phone: "+998900000000",
    inGroup: true,
    state: "DEBTOR",
    days: 18,
    feeUzs: 500_000,
    ownFeeUzs: null,
    promise: null,
    firstLesson: null,
    startedOn: "2026-09-08",
    approvedParents: 1,
    coveredUntil: "2026-12-07",
    overdueDays: 18,
    nextPeriodStart: "2026-12-08",
    partials: [],
    paid: null,
  }) as unknown as OfflineLedgerRow;

/** Server javobi testda: yozilgan, olib tashlangan va qaytarilgan chek keyingi javobda koʻrinadi */
async function openPayments(page: Page, receipts: ChatReceiptView[]) {
  const s = { receipts, sent: [] as ReceiptLine[][] };
  const json = (path: string, body: () => unknown) => page.route(path, (r) => r.fulfill({ json: body() }));
  await json("**/api/admin/groups", () => [GROUP]);
  await json("**/api/admin/payments?*", () => []);
  await json("**/api/admin/offline-payments/finished", () => []);
  await json("**/api/admin/offline-payments/income?*", () => ({
    month: "2026-12",
    groupsUzs: 3_800_000,
    onlineUzs: 0,
    essaysUzs: 0,
    totalUzs: 3_800_000,
    essaysCount: 0,
    otherMonths: [],
    left: { students: 0, amountUzs: 0 },
  }));
  await json("**/api/admin/offline-payments?*", () => {
    const rows = [debtor("s0", "Akmal Joʻrayev"), debtor("s1", "Dilnoza Allayarova")];
    const totals = { students: 2, paid: 0, partial: 0, debtors: 2, waiting: 0, free: 0, noStart: 0 };
    return { group: { id: "g1", name: GROUP.name, monthlyFeeUzs: 500_000 }, month: "2026-12", rows, totals, lastReminderAt: null } as OfflineLedger;
  });
  await page.route("**/api/admin/chat-receipts?*", (r) => {
    const status = new URL(r.request().url()).searchParams.get("status");
    return r.fulfill({ json: s.receipts.filter((x) => x.status === status) });
  });
  await page.route("**/api/admin/chat-receipts/*/image?*", (r) => r.fulfill({ contentType: "image/svg+xml", body: PHOTO }));
  await page.route(/chat-receipts\/\w+\/(accept|undo|dismiss|restore)$/, (r) => {
    const [id, what] = r.request().url().split("/").slice(-2);
    if (what === "accept") s.sent.push((r.request().postDataJSON() as { lines: ReceiptLine[] }).lines);
    const status = what === "accept" ? "ACCEPTED" : what === "dismiss" ? "DISMISSED" : "PENDING";
    const payments = what === "accept" ? [{ name: "Dilnoza Allayarova", month: "2026-12", amountUzs: 500_000 }] : [];
    s.receipts = s.receipts.map((x) => (x.id === id ? { ...x, status, payments, reviewedBy: status === "PENDING" ? null : "Ustoz" } : x));
    return r.fulfill({ json: { ok: true, already: false } });
  });
  await settle(page);
  await goTo(page, "/tolovlar");
  return s;
}
const card = (page: Page, name: string) => page.getByRole("listitem", { name: `${name} yuborgan chek` });
const pick = (c: Locator, name: string | RegExp) => c.getByRole("button", { name, exact: true });
const shot = async (page: Page, name: string, fullPage = false) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${test.info().project.name}-${name}.png`, fullPage });
};
/** Yonga chiqqan joy ham, matni sigʻmagan tugma ham yoʻq */
async function tidy(page: Page) {
  expect(await overflowX(page)).toBeLessThanOrEqual(0);
  const bad = await page.evaluate(() =>
    [...document.querySelectorAll("li button, li p, li input")]
      .filter((e) => {
        const r = e.getBoundingClientRect();
        return r.width > 0 && (r.left < -1 || r.right > innerWidth + 1 || (e.tagName === "BUTTON" && e.scrollWidth > e.clientWidth + 1));
      })
      .map((e) => (e.textContent ?? "").slice(0, 40)),
  );
  expect(bad).toEqual([]);
}

for (const width of [320, 360, 375, 393, 412, 430, 1440])
  for (const scheme of ["light", "dark"] as const)
    test(`${width} ${scheme}: chek tepada, qarzdor farzand va oyi tanlangan, summa boʻsh; yozilgach yoʻqoladi`, async ({ browser }) => {
      const page = await openPanel(browser, { width, height: width === 1440 ? 900 : 800 });
      await page.emulateMedia({ colorScheme: scheme });
      const s = await openPayments(page, [two(), partial(), alien()]);
      if (width === 1440) await page.getByRole("button", { name: /Chek kutmoqda/ }).click();
      await expect(page.getByRole("heading", { name: "3 ta chek kutmoqda" })).toBeVisible();
      const c = card(page, "Nargiza Allayarova");
      await expect(c).toContainText("2 oʻquvchining onasi");
      await expect(c).toContainText(/Bugun \d\d:\d\d, botga yuborgan/);
      await expect(pick(c, "Dilnoza")).toHaveAttribute("aria-pressed", "true");
      await expect(pick(c, "8-dekabr – 7-yanvar")).toHaveAttribute("aria-pressed", "true");
      await expect(c.getByLabel("Summa (soʻm)")).toHaveValue("");
      await expect(pick(c, "Pul tushdi")).toBeDisabled();
      await expect(card(page, "Zafar")).toContainText("Guruhda oʻqiydigan farzandi topilmadi");
      await expect(pick(card(page, "Zafar"), "Pul tushdi")).toHaveCount(0);
      await settle(page);
      await tidy(page);
      await shot(page, `${width}-${scheme}-1`, true);

      // Klaviatura ochiq: summa maydoni koʻrinib turadi
      if (width < 768) await page.setViewportSize({ width, height: 480 });
      const sum = c.getByLabel("Summa (soʻm)");
      await sum.click();
      await sum.fill("300000");
      await expect(c).toContainText("Qisman yoziladi, yana 200 000 soʻm qoladi");
      await expect(sum).toBeInViewport();
      await tidy(page);
      await shot(page, `${width}-${scheme}-2`);
      if (width < 768) await page.setViewportSize({ width, height: 800 });

      await pick(c, "Ikkalasi").click();
      await expect(c).toContainText("Dilnoza: 8-dekabr – 7-yanvar; Feruza: 8-yanvar – 7-fevral");
      await sum.fill("900000");
      await expect(c).toContainText("Dilnoza: 500 000 soʻm, Feruza: 400 000 soʻm");
      await settle(page);
      await tidy(page);
      await c.scrollIntoViewIfNeeded();
      await shot(page, `${width}-${scheme}-3`);
      await pick(c, "Pul tushdi").click();
      await expect(c).toHaveCount(0);
      await expect(page.getByRole("heading", { name: "2 ta chek kutmoqda" })).toBeVisible();
      expect(s.sent).toEqual([
        [
          { studentId: "s1", kind: "PERIOD", month: "2026-12", start: "2026-12-08", end: "2027-01-07", amountUzs: 500_000 },
          { studentId: "s2", kind: "PERIOD", month: "2027-01", start: "2027-01-08", end: "2027-02-07", amountUzs: 400_000 },
        ],
      ]);
      await page.context().close();
    });

test("Xabardan qaytariladi: yozilgan pul ham, «Bu chek emas» ham; tarixda koʻrinadi", async ({ browser }) => {
  const page = await openPanel(browser, { width: 375, height: 800 });
  await openPayments(page, [two()]);
  const c = card(page, "Nargiza Allayarova");
  await pick(c, "Oyligi 500 000 soʻm").click();
  await pick(c, "Pul tushdi").click();
  await expect(c).toHaveCount(0);
  await shot(page, "yozildi");
  await page.getByRole("button", { name: "Qaytarish" }).click();
  await expect(c).toBeVisible();
  await pick(c, "Bu chek emas").click();
  await expect(c).toHaveCount(0);
  await page.getByRole("button", { name: "Qaytarish" }).click();
  await expect(c).toBeVisible();
  await pick(c, "Bu chek emas").click();
  await expect(c).toHaveCount(0);

  await goTo(page, "/tolovlar?tab=REJECTED");
  const row = page.getByRole("listitem").filter({ hasText: "Nargiza Allayarova" });
  await expect(row).toContainText("«Chek emas» dedi: Ustoz");
  await settle(page);
  await tidy(page);
  await shot(page, "tarix");
  await row.getByRole("button", { name: "Qaytarish" }).click();
  await expect(row.getByRole("button", { name: "Bu chek emas" }).or(page.getByText("Roʻyxat boʻsh"))).toBeVisible();
  await page.context().close();
});

test("Rasm kattalashadi; «Boshqa» kunni oʻzi tanlaydi; oyning qolgani birinchi turadi", async ({ browser }) => {
  const page = await openPanel(browser, { width: 320, height: 800 });
  const s = await openPayments(page, [partial()]);
  const c = card(page, "Muhammadsodiq Abdurahmonov-Toʻxtamurodov");
  await c.getByRole("button", { name: "Chekni kattalashtirish" }).click();
  await expect(page.getByRole("dialog", { name: "Toʻlov cheki" })).toBeVisible();
  await page.getByRole("button", { name: "Yopish" }).click();
  await expect(pick(c, "8-dekabr – 7-yanvar qolgani")).toHaveAttribute("aria-pressed", "true");
  await expect(pick(c, "Qolgani 200 000 soʻm")).toBeVisible();
  await pick(c, "Boshqa").click();
  await c.getByLabel("Summa (soʻm)").fill("1000000");
  await expect(pick(c, "Pul tushdi")).toBeDisabled();
  await c.getByRole("button", { name: /Qaysi kundan/ }).click();
  await settle(page);
  await tidy(page);
  await shot(page, "boshqa", true);
  await c.getByRole("button", { name: /, 1-/ }).click();
  await expect(c).toContainText("2 oyga: 1-");
  await pick(c, "Pul tushdi").click();
  await expect(c).toHaveCount(0);
  expect(s.sent[0]).toMatchObject([{ studentId: "s3", kind: "PERIOD", amountUzs: 1_000_000 }]);
  await page.context().close();
});

// 28.12 da bitta ota-ona 18 ta rasm yuborgan, 18 ta qator boʻlgan: endi albom bitta qator, rasmlari ochilganda ostma-ost
for (const scheme of ["light", "dark"] as const)
  test(`${scheme}: albom bitta chek, hamma rasmi ochiladi, telefonlarda sigʻadi`, async ({ browser }) => {
    const page = await openPanel(browser, { width: 320, height: 700 });
    await page.emulateMedia({ colorScheme: scheme });
    await openPayments(page, [{ ...two(), photos: 3 }]);
    const open = card(page, "Nargiza Allayarova").getByRole("button", { name: "Chekni kattalashtirish" });
    for (const width of [320, 360, 375, 393, 412, 430]) {
      await page.setViewportSize({ width, height: 700 });
      await expect(open).toContainText("3 ta rasm");
      await tidy(page);
      await shot(page, `albom-${scheme}-${width}`);
      await open.click();
      const full = page.getByRole("dialog", { name: "Toʻlov cheki" });
      await expect(full.getByRole("img")).toHaveCount(3);
      await full.getByRole("img").last().scrollIntoViewIfNeeded();
      await expect(full.getByRole("img").last()).toBeInViewport();
      expect(await overflowX(page)).toBeLessThanOrEqual(0);
      await shot(page, `albom-ochiq-${scheme}-${width}`);
      await full.getByRole("button", { name: "Yopish" }).click();
      await expect(full).toHaveCount(0);
    }
  });
