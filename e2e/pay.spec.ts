import { expect, test, type Page } from "@playwright/test";
import { paymentNotice, type BillingView, type MyOfflineBilling, type MyPayment, type OfflinePayState } from "@onatili/shared";
import { overflowX, shot, signUpStudent } from "./app";
import { samplePng } from "./essay-mocks";

// «Toʻlov» (maket ilova-11, tasdiqlangan rasm 2026-12-25). Holatlar uchun GET /billing javobi testda beriladi;
// API tomoni: apps/api/test/group-receipt.e2e.test.ts va offline-billing.e2e.test.ts.

const TODAY = "2026-12-25";
const CARD = { number: "8600000000000000", holder: "Namuna Namunaviy", note: null };
const receipt = (over: Partial<MyPayment> = {}): MyPayment => ({
  id: "p1",
  planName: "Oylik toʻlov",
  amountUzs: 350_000,
  status: "PENDING",
  reviewNote: null,
  createdAt: "2026-12-24T09:05:00.000Z",
  isGroupFee: true,
  ...over,
});
const period = (start: string, end: string) => ({ start, end, amountUzs: 350_000, paidOn: start });
const HISTORY = [period("2026-11-10", "2026-12-10"), period("2026-10-11", "2026-11-10"), period("2026-09-11", "2026-10-11")];

function group(state: OfflinePayState, coveredUntil: string | null, over: Partial<MyOfflineBilling> = {}): MyOfflineBilling {
  const payment = { state, feeUzs: 350_000, coveredUntil, ...paymentNotice({ state, coveredUntil }, TODAY) };
  return { groupName: "Du-Chor-Ju 9:00", monthlyFeeUzs: 350_000, months: [], pending: null, rejected: null, payment, history: HISTORY, ...over };
}
const LATE = group("DEBTOR", "2026-12-10");
const view = (offline: MyOfflineBilling | null, over: Partial<BillingView> = {}): BillingView => ({
  plans: [],
  card: CARD,
  subscription: null,
  pending: null,
  history: [],
  offline,
  ...over,
});
const PLAN = { id: "m1", name: "Oylik obuna", priceUzs: 150_000, durationDays: 30, description: null };
const REJECTED = receipt({ planName: "Oylik obuna", amountUzs: 150_000, isGroupFee: false, status: "REJECTED", reviewNote: "Rasm xira" });
/** 10-rasm: guruhsiz oʻquvchi, cheki rad etilgan, bitta tarif */
const ONLINE_BAD = view(null, { plans: [PLAN], rejected: REJECTED, history: [REJECTED] });
/** Ikki tarif, faol obuna */
const ONLINE = view(null, {
  subscription: { planName: "Oylik obuna", endsAt: "2026-12-30T10:00:00.000Z" },
  plans: [
    { id: "m1", name: "Oylik obuna", priceUzs: 99_000, durationDays: 30, description: null },
    { id: "m3", name: "Uch oylik obuna", priceUzs: 249_000, durationDays: 90, description: "Har oyi 83 000 soʻmdan" },
  ],
  history: [receipt({ id: "h1", planName: "Oylik obuna", amountUzs: 99_000, isGroupFee: false, status: "APPROVED" })],
});

/** Holatni `state.view` orqali almashtirsa boʻladi (yuborish va bekor qilishdan keyingi javob) */
async function openPay(page: Page, first: BillingView) {
  const state = { view: first, sent: [] as string[], cancelled: 0 };
  await page.route("**/api/billing", (r) => r.fulfill({ json: state.view }));
  await page.route("**/api/billing/payments?*", (r) => {
    state.sent.push(new URL(r.request().url()).search);
    if (state.view.offline) state.view = view({ ...state.view.offline, pending: receipt() });
    return r.fulfill({ json: receipt() });
  });
  await page.route("**/api/billing/payments/p1", (r) => {
    state.cancelled++;
    state.view = view(LATE);
    return r.fulfill({ json: { ok: true } });
  });
  await signUpStudent(page, "Dilnoza", "/subscribe");
  await expect(page.getByRole("heading", { name: "Toʻlov", exact: true })).toBeVisible();
  return state;
}
const status = (page: Page) => page.getByTestId("pay-status");
const sendInput = (page: Page) => page.getByLabel("Chek rasmini yuborish");
const png = async (page: Page) => ({ name: "chek.png", mimeType: "image/png", buffer: await samplePng(page) });

test("guruh, muddati oʻtgan: qizil yozuv, karta, davrlar; chek pastdagi tugma bilan yuboriladi va bekor qilinadi", async ({ page }) => {
  const s = await openPay(page, view(LATE));
  await expect(page.getByText("Du-Chor-Ju 9:00 guruhi, oyiga 350 000 soʻm")).toBeVisible();
  await expect(status(page)).toHaveAttribute("data-tone", "bad");
  await expect(status(page).getByText("350 000 soʻm toʻlashingiz kerak", { exact: true })).toBeVisible();
  await expect(status(page).getByText("Toʻlov muddati 10-dekabrda tugagan", { exact: true })).toBeVisible();
  await expect(page.getByText("Barcha darslar va testlar ochiq")).toHaveCount(0);
  await expect(page.getByTestId("pay-card")).toContainText("8600 0000 0000 0000");
  await page.setViewportSize({ width: 360, height: 800 });
  await page.getByRole("button", { name: "Nusxalash" }).click();
  await expect(page.getByRole("button", { name: "Nusxalandi" })).toBeVisible();
  await copyBeside(page, 360); // uzunroq yozuv ham pastga tushib ketmaydi
  const rows = page.getByTestId("pay-history").getByRole("listitem");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText("10-noyabr – 10-dekabr");
  await expect(rows.nth(0)).toContainText("10-noyabr kuni toʻlangan");
  await expect(rows.nth(0)).toContainText("350 000 soʻm");

  await sendInput(page).setInputFiles(await png(page));
  await expect(page.getByTestId("pay-pending")).toContainText("Chekingiz tekshirilmoqda");
  expect(s.sent).toEqual(["?group=1"]);
  // Tekshirilayotganda: «toʻlashingiz kerak» ham, ikkinchi chek ham yoʻq
  await expect(status(page)).toHaveCount(0);
  await expect(sendInput(page)).toHaveCount(0);
  page.on("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "Chekni bekor qilish" }).click();
  await expect(sendInput(page)).toBeAttached();
  expect(s.cancelled).toBe(1);
});

test("chek yuborilmasa sababi tugma ustida chiqadi", async ({ page }) => {
  await openPay(page, view(LATE));
  await page.route("**/api/billing/payments?*", (r) => r.fulfill({ status: 409, json: { message: "Avvalgi chekingiz hali tekshirilmoqda" } }));
  await sendInput(page).setInputFiles(await png(page));
  await expect(page.getByRole("alert").filter({ hasText: "Avvalgi chekingiz hali tekshirilmoqda" })).toBeVisible();
});

test("guruh, qolgan holatlar: toʻlangan, rad etilgan, karta yoʻq, bepul, yangi", async ({ page }) => {
  const s = await openPay(page, view(group("PAID", "2027-01-10")));
  const show = async (v: BillingView) => {
    s.view = v;
    await page.reload();
    await expect(page.getByRole("heading", { name: "Toʻlov", exact: true })).toBeVisible();
  };
  await expect(status(page)).toHaveAttribute("data-tone", "ok");
  await expect(status(page)).toContainText("10-yanvargacha toʻlangan");
  await expect(sendInput(page)).toBeAttached();

  await show(view({ ...LATE, rejected: receipt({ status: "REJECTED", reviewNote: "Summa koʻrinmayapti" }) }));
  await expect(page.getByTestId("pay-rejected")).toContainText("Chekingiz qabul qilinmadi: summa koʻrinmayapti.");
  await expect(sendInput(page)).toBeAttached();

  await show(view(LATE, { card: null }));
  await expect(page.getByTestId("pay-no-card")).toContainText("Darsda naqd toʻlang");
  await expect(status(page)).toHaveAttribute("data-tone", "bad");
  await expect(sendInput(page)).toHaveCount(0);

  await show(view(group("FREE", null, { monthlyFeeUzs: 0, history: [] })));
  await expect(status(page)).toContainText("Siz bepul oʻqiysiz");
  await expect(page.getByTestId("pay-card")).toHaveCount(0);
  await expect(sendInput(page)).toHaveCount(0);

  await show(view(group("NEW", null, { history: [] })));
  await expect(status(page)).toContainText("Toʻlov hali kiritilmagan");
  await expect(sendInput(page)).toBeAttached();
});

test("guruhsiz, cheki rad etilgan: sababi tepada; rasm avval koʻrsatiladi, keyin yuboriladi", async ({ page }) => {
  const s = await openPay(page, ONLINE_BAD);
  await expect(page.getByText("Oylik obuna, 30 kunga 150 000 soʻm")).toBeVisible();
  const bad = page.getByTestId("pay-rejected");
  await expect(bad.getByText("Chekingiz qabul qilinmadi: rasm xira.", { exact: true })).toBeVisible();
  await expect(bad.getByText("Tiniqroq rasm bilan qayta yuboring.", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(["Tarif", "Kartaga 150 000 soʻm oʻtkazing", "Izoh", "Toʻlovlar tarixi"]);
  await expect(page.getByText("Barcha videodarslar")).toHaveCount(0);
  await expect(page.getByTestId("pay-checked")).toContainText("24-dekabr, rasm xira");
  await expect(page.getByTestId("pay-checked")).toContainText("Rad etilgan");

  await sendInput(page).setInputFiles(await png(page));
  await expect(page.getByTestId("pay-preview").getByRole("img", { name: "Chek" })).toBeInViewport();
  expect(s.sent).toEqual([]); // rasm tanlashning oʻzi yubormaydi
  await page.getByLabel("Boshqa rasm tanlash").setInputFiles(await png(page));
  const send = page.getByRole("button", { name: "Chekni yuborish" });
  await expect(send).toBeInViewport({ ratio: 1 });
  await shot(page, "pay", `${test.info().project.name}-tanlangan`);
  // Klaviatura ochiq (ekran past): yozilayotgan maydon tugma ostida qolmaydi
  const note = page.getByLabel("Izoh");
  await page.setViewportSize({ width: 390, height: 430 });
  await note.focus();
  const gap = async () => {
    const [box, foot] = [await note.boundingBox(), await send.boundingBox()];
    return (foot?.y ?? 0) - (box?.y ?? 0) - (box?.height ?? 0);
  };
  await expect.poll(gap).toBeGreaterThan(0);
  await note.fill("Onam");
  await send.click();
  await expect.poll(() => s.sent).toEqual(["?planId=m1&note=Onam"]);
});

test("guruhsiz, ikki tarif va faol obuna: tanlangan tarif summasi kartada va yuborishda", async ({ page }) => {
  const s = await openPay(page, ONLINE);
  await expect(status(page)).toContainText("Obunangiz faol");
  await expect(status(page)).toContainText("30-dekabrgacha");
  await page.getByRole("radio", { name: /Uch oylik/ }).click();
  await expect(page.getByTestId("pay-card")).toContainText("Kartaga 249 000 soʻm oʻtkazing");
  await sendInput(page).setInputFiles(await png(page));
  await page.getByRole("button", { name: "Chekni yuborish" }).click();
  await expect.poll(() => s.sent).toEqual(["?planId=m3"]);
});

/** Ustoz kirishni yopgan: /me va kirish javobida accessMode almashtiriladi */
async function closeAccess(page: Page) {
  const patch = (user: object) => ({ ...user, accessMode: "CLOSED" });
  await page.route("**/api/me", async (r) => {
    const res = await r.fetch();
    return r.fulfill({ response: res, json: patch((await res.json()) as object) });
  });
  await page.route("**/api/auth/telegram", async (r) => {
    const res = await r.fetch();
    const json = (await res.json()) as { user: object };
    return r.fulfill({ response: res, json: { ...json, user: patch(json.user) } });
  });
}

test("ustoz kirishini yopgan: faqat sabab va «Ustozga yozish»", async ({ page }) => {
  await closeAccess(page);
  await openPay(page, ONLINE_BAD);
  await expect(page.getByTestId("pay-closed")).toContainText("Ustoz kirishingizni vaqtincha yopgan");
  for (const id of ["pay-card", "pay-rejected", "pay-checked", "pay-status"]) await expect(page.getByTestId(id)).toHaveCount(0);
  await expect(sendInput(page)).toHaveCount(0);
  for (const [width, scheme] of [
    [320, "dark"],
    [390, "light"],
  ] as const) {
    await page.setViewportSize({ width, height: 844 });
    await page.evaluate((x) => (document.documentElement.dataset.scheme = x), scheme);
    expect(await overflowX(page)).toBeLessThanOrEqual(0);
    await shot(page, "pay", `${test.info().project.name}-yopilgan-${width}-${scheme}`);
  }
  await page.getByRole("button", { name: "Ustozga yozish" }).click();
  await expect.poll(() => new URL(page.url()).pathname).toBe("/chat");
});

/** Yuborish tugmasi ekranda; 360 va undan keng telefonda «Nusxalash» karta raqami yonida */
async function lateFits(page: Page, width: number) {
  await expect(page.locator("label", { hasText: "Chek rasmini yuborish" })).toBeInViewport({ ratio: 1 });
  if (width >= 360) await copyBeside(page, width);
}
async function copyBeside(page: Page, width: number) {
  const number = await page.getByText("8600 0000 0000 0000").boundingBox();
  const copy = await page.getByTestId("pay-card").getByRole("button").boundingBox();
  expect(copy?.y ?? 999, `${width}: tugma raqam yonida`).toBeLessThan((number?.y ?? 0) + (number?.height ?? 0));
}

const SCREENS: Record<string, BillingView> = {
  kechikkan: view(LATE),
  tolangan: view(group("PAID", "2027-01-10")),
  tekshirilmoqda: view({ ...LATE, pending: receipt() }),
  rad: view({ ...LATE, rejected: receipt({ status: "REJECTED", reviewNote: "Summa koʻrinmayapti" }) }),
  kartasiz: view(LATE, { card: null }),
  bepul: view(group("FREE", null, { monthlyFeeUzs: 0, history: [] })),
  online: ONLINE,
  onlinerad: ONLINE_BAD,
};

for (const [name, v] of Object.entries(SCREENS))
  test(`${name}: 320–430 enida, ikki rejimda yonga surilmaydi, tugma pastda turadi`, async ({ page }) => {
    await openPay(page, v);
    await expect(page.locator("[aria-busy=true]")).toHaveCount(0);
    for (const scheme of ["light", "dark"]) {
      await page.evaluate((x) => (document.documentElement.dataset.scheme = x), scheme);
      for (const width of [320, 360, 375, 390, 412, 430]) {
        await page.setViewportSize({ width, height: 844 });
        expect(await overflowX(page), `${name} ${width}`).toBeLessThanOrEqual(0);
        if (name === "kechikkan" || name === "onlinerad") await lateFits(page, width);
        if (width === 320 || width === 390) await shot(page, "pay", `${test.info().project.name}-${name}-${width}-${scheme}`);
      }
    }
  });

test("oyning bir qismi toʻlangan: qancha qolgani sariq yozuvda va tarixda, chek yuborsa boʻladi", async ({ page }) => {
  const restUzs = 150_000;
  const partial = group("PAID", "2027-01-10");
  const history = [{ start: "2026-12-11", end: "2027-01-10", amountUzs: 200_000, paidOn: "2026-12-11", restUzs }, ...HISTORY];
  await openPay(page, view({ ...partial, payment: partial.payment && { ...partial.payment, restUzs }, history }));
  await expect(status(page)).toHaveAttribute("data-tone", "warn");
  await expect(status(page)).toContainText("Yana 150 000 soʻm qoldi");
  await expect(status(page)).toContainText("11-dekabr – 10-yanvar uchun 200 000 soʻm toʻlangan");
  await expect(page.getByTestId("pay-history").getByRole("listitem").first()).toContainText("Yana 150 000 soʻm qoldi");
  await expect(sendInput(page)).toBeAttached();
  for (const width of [320, 360, 375, 393, 412, 430])
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize({ width, height: 780 });
      expect(await overflowX(page)).toBeLessThanOrEqual(0);
      await shot(page, "qisman", `${test.info().project.name}-pay-${width}-${colorScheme}`);
    }
});
