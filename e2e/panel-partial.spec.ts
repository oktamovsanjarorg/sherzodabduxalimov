import type { AdminGroup, OfflineLedger, OfflineLedgerRow, PartialMonth } from "@onatili/shared";
import { expect, test, type Page } from "@playwright/test";
import { overflowX } from "./app";
import { goTo, openPanel, settle } from "./panel";

// Toʻlovlar → «Qisman» (tolov-1, tasdiqlangan rasm 2026-12-26). Hisob API'da tekshiriladi: apps/api/test/offline-partial.e2e.test.ts

const DEC = { month: "2026-12", start: "2026-12-08", end: "2027-01-07" };
const rest = (paidUzs: number, confirmed: boolean, over: Partial<PartialMonth> = {}): PartialMonth => ({
  ...DEC,
  priceUzs: 500_000,
  restUzs: 500_000 - paidUzs,
  confirmed,
  paidUzs,
  paidOn: DEC.start,
  money: [{ amountUzs: paidUzs, paidOn: DEC.start }],
  ...over,
});
function row(id: string, name: string, partials: PartialMonth[], over: Partial<OfflineLedgerRow> = {}): OfflineLedgerRow {
  const paidUzs = partials[0]?.paidUzs ?? 500_000;
  return {
    studentId: id,
    name,
    username: null,
    phone: "+998900000000",
    inGroup: true,
    state: "PAID",
    days: 0,
    feeUzs: 500_000,
    ownFeeUzs: null,
    promise: null,
    firstLesson: null,
    startedOn: "2026-09-08",
    approvedParents: 1,
    coveredUntil: DEC.end,
    overdueDays: null,
    nextPeriodStart: "2027-01-08",
    partials,
    paid: {
      amountUzs: paidUzs,
      note: "Naqd",
      paidAt: "2026-12-08T06:00:00.000Z",
      markedBy: "Ustoz",
      month: DEC.month,
      periodStart: DEC.start,
      periodEnd: DEC.end,
      paidOn: DEC.start,
      lateDays: 0,
      parts: [{ amountUzs: paidUzs, paidOn: DEC.start }],
    },
    ...over,
  } as OfflineLedgerRow;
}
const GROUP: AdminGroup = { id: "g1", name: "Se-Pay-Shan 16:00", schedule: null, isActive: true, studentCount: 4 };

const students = (): OfflineLedgerRow[] => [
  row("paid", "Diyor Qodirov", []),
  row("part", "Farruh Xolmatov", [rest(300_000, true)]),
  row("old", "Shahnozaxon Abdurahmonova-Toʻxtamurodova", [rest(400_000, false)]),
  row("debt", "Islom Berdiyev", [rest(350_000, true, { month: "2026-11", start: "2026-11-08", end: "2026-12-07" })], {
    state: "DEBTOR",
    days: 19,
    coveredUntil: "2026-12-07",
    nextPeriodStart: "2026-12-08",
    paid: null,
  }),
];

/** Server javobi testda: yozilgan pul va «chegirma» keyingi javobda koʻrinadi */
async function openPayments(page: Page) {
  // Maʼlumot dekabrniki: haqiqiy sana bilan yanvardan boshlab matn «Dekabrdan yana…» boʻlib oʻzgaradi
  await page.clock.setFixedTime(new Date("2026-12-26T12:00:00+05:00"));
  const s = {
    rows: students(),
    sent: [] as Record<string, unknown>[],
  };
  const find = (id: unknown) => {
    const r = s.rows.find((x) => x.studentId === id);
    if (!r) throw new Error(`Oʻquvchi yoʻq: ${String(id)}`);
    return r;
  };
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
  await json("**/api/admin/offline-payments?*", (): OfflineLedger => {
    const totals = { students: 4, paid: 1, partial: 2, debtors: 1, waiting: 0, free: 0, noStart: 0 };
    return { group: { id: "g1", name: GROUP.name, monthlyFeeUzs: 500_000 }, month: "2026-12", rows: s.rows, totals, lastReminderAt: null } as OfflineLedger;
  });
  await page.route("**/api/admin/offline-payments/student/*", (r) => {
    const x = find(r.request().url().split("/").pop());
    const { name, coveredUntil, nextPeriodStart, startedOn, partials, feeUzs } = x;
    return r.fulfill({ json: { today: "2026-12-26", name, approvedParents: 1, coveredUntil, nextPeriodStart, startedOn, partials, feeUzs, hasGroup: true } });
  });
  await page.route("**/api/admin/offline-payments/rest", (r) => {
    const d = r.request().postDataJSON() as { studentId: string; amountUzs: number; paidOn: string };
    s.sent.push(d);
    const x = find(d.studentId);
    const [p] = x.partials;
    const money = [...(p?.money ?? []), { amountUzs: d.amountUzs, paidOn: d.paidOn }];
    const paidUzs = money.reduce((t, m) => t + m.amountUzs, 0);
    x.partials = paidUzs < 500_000 ? [rest(paidUzs, true, { money, paidOn: d.paidOn })] : [];
    if (x.paid) x.paid = { ...x.paid, amountUzs: paidUzs, parts: money };
    return r.fulfill({ json: { ok: true } });
  });
  await page.route("**/api/admin/offline-payments/rest-kind", (r) => {
    const d = r.request().postDataJSON() as { studentId: string; kind: string };
    s.sent.push(d);
    find(d.studentId).partials = d.kind === "DISCOUNT" ? [] : [rest(400_000, d.kind === "WAIT")];
    return r.fulfill({ json: { ok: true } });
  });
  await settle(page);
  await goTo(page, "/tolovlar");
  return s;
}
const chip = (page: Page, name: RegExp) => page.getByRole("radiogroup", { name: "Holat boʻyicha" }).or(page.getByLabel("Holat boʻyicha")).getByText(name);
const item = (page: Page, name: string) => page.getByRole("listitem").filter({ hasText: name });
const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${test.info().project.name}-${name}.png` });
};
/** Ekrandagi hamma tugma va matn oʻz joyida: yonga chiqmagan, tugmalar ustma-ust emas */
async function tidy(page: Page) {
  expect(await overflowX(page)).toBeLessThanOrEqual(0);
  const bad = await page.evaluate(() =>
    [...document.querySelectorAll("button, li, input")]
      .map((e) => ({
        r: e.getBoundingClientRect(),
        t: (e.textContent ?? "").slice(0, 40),
        chip: !!e.closest("[role=radiogroup], [aria-label='Holat boʻyicha']"),
      }))
      .filter((x) => !x.chip && x.r.width > 0 && (x.r.left < -1 || x.r.right > innerWidth + 1))
      .map((x) => x.t),
  );
  expect(bad).toEqual([]);
}

for (const width of [320, 360, 375, 393, 412, 430, 1440])
  for (const scheme of ["light", "dark"] as const)
    test(`${width} ${scheme}: «Qisman» — necha pul, qachon, qancha qolgani; «Qolgani» oynasi`, async ({ browser }) => {
      const page = await openPanel(browser, { width, height: width === 1440 ? 900 : 800 });
      await page.emulateMedia({ colorScheme: scheme });
      const s = await openPayments(page);
      await expect(chip(page, /^Toʻlagan/)).toContainText("1");
      await chip(page, /^Qisman/).click();
      const farruh = item(page, "Farruh Xolmatov");
      await expect(farruh).toContainText("300 000 soʻm toʻladi, 8-dekabr");
      await expect(farruh).toContainText("Yana 200 000 soʻm qoldi");
      await expect(farruh.getByRole("button", { name: "Chegirma edi" })).toHaveCount(0);
      // Eski yozuv: ustoz bir bosishda yopadi. Qarzdorning oldingi oydan qolgani ham shu yerda
      await expect(item(page, "Shahnozaxon").getByRole("button", { name: "Chegirma edi" })).toBeVisible();
      await expect(item(page, "Islom Berdiyev")).toContainText("Noyabrdan yana 150 000 soʻm qoldi");
      await expect(page.getByText("Bosmaguningizcha ularga eslatma bormaydi")).toBeVisible();
      await tidy(page);
      await shot(page, `${width}-${scheme}-1`);

      await farruh.getByRole("button", { name: "Qolgani" }).click();
      const sheet = page.getByRole("dialog");
      await expect(sheet.getByLabel("Summa (soʻm)")).toHaveValue(/200.000/);
      await expect(sheet).toContainText("300 000 soʻm, 8-dekabr");
      await settle(page);
      await tidy(page);
      await shot(page, `${width}-${scheme}-2`);
      // Klaviatura ochiq: maydon koʻrinib tursin
      await sheet.getByLabel("Summa (soʻm)").focus();
      if (width < 768) await page.setViewportSize({ width, height: 480 });
      await sheet.getByLabel("Summa (soʻm)").fill("150000");
      await expect(sheet).toContainText("Yana 50 000 soʻm qoladi");
      await settle(page);
      await expect(sheet.getByLabel("Summa (soʻm)")).toBeInViewport();
      await tidy(page);
      await shot(page, `${width}-${scheme}-3`);
      if (width < 768) await page.setViewportSize({ width, height: 800 });
      await expect(sheet).toContainText("150 000 soʻm, qanday toʻladi?");
      await sheet.getByRole("button", { name: "Kartaga" }).click();
      await expect(farruh).toContainText("Yana 50 000 soʻm qoldi");
      expect(s.sent).toMatchObject([{ studentId: "part", month: "2026-12", amountUzs: 150_000, paidOn: "2026-12-26", note: "Kartaga" }]);
      await page.context().close();
    });

test("«Chegirma edi»: bir bosishda «Toʻlagan»ga oʻtadi, xabardan qaytariladi", async ({ browser }) => {
  const page = await openPanel(browser, { width: 375, height: 800 });
  const s = await openPayments(page);
  await chip(page, /^Qisman/).click();
  await item(page, "Shahnozaxon").getByRole("button", { name: "Chegirma edi" }).click();
  await expect(item(page, "Shahnozaxon")).toHaveCount(0);
  await tidy(page);
  await shot(page, "chegirma");
  await page.getByRole("button", { name: "Qaytarish" }).click();
  await expect(item(page, "Shahnozaxon")).toBeVisible();
  expect(s.sent.map((x) => x.kind)).toEqual(["DISCOUNT", "ASK"]);
  await page.context().close();
});

test("«Toʻladi»: kam summa qancha qolishini aytadi, «Chegirma»da qarz yozilmaydi; oldingi qolgani eslatiladi", async ({ browser }) => {
  const page = await openPanel(browser, { width: 320, height: 800 });
  await openPayments(page);
  await expect(item(page, "Islom Berdiyev")).toContainText("Oldingi oydan yana 150 000 soʻm qolgan");
  await item(page, "Islom Berdiyev").getByRole("button", { name: "Toʻladi" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Summa (soʻm)").fill("300000");
  await expect(sheet).toContainText("Dekabr uchun yana 200 000 soʻm qoladi");
  await settle(page);
  await tidy(page);
  await shot(page, "toladi");
  // Turi oldindan tanlanmagan; «Chegirma» faqat kam summada chiqadi
  const method = sheet.getByRole("group", { name: "Qanday toʻladi" });
  await expect(method.getByRole("button")).toHaveText(["Naqd", "Kartaga", "Chegirma"]);
  await expect(sheet.getByRole("radio", { name: "Naqd" })).toHaveCount(0);
  await sheet.getByLabel("Summa (soʻm)").fill("500000");
  await expect(method.getByRole("button")).toHaveText(["Naqd", "Kartaga"]);
  await sheet.getByRole("button", { name: "Qolganini yozish" }).click();
  await expect(sheet.getByLabel("Summa (soʻm)")).toHaveValue(/150.000/);
  await page.context().close();
});
