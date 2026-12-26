import { addMonths, monthBounds, rangeTitle, type ExpenseRow, type ExpenseSum } from "@onatili/shared";
import { expect, test } from "@playwright/test";
import { openPanel, settle } from "./panel";
import { TODAY, THIS, PREV, money, SPENT, STATS, FULL, crowded, plain, overflow, messy, open, WITH_EXPENSES, LONG } from "./stats-mock";

const SHOTS = process.env.SHOTS ?? "e2e/.results/stats";

// Statistika (panel-12, tolov-2): davr tepada tanlanadi, xarajat boʻlsa «Qoʻlingizda qoldi»; bitta ixcham karta, boʻsh kartalar bitta gapda, maʼlumot chiqsa karta qaytadi

for (const width of [320, 360, 375, 393, 412, 430, 1440]) {
  test(`${width}: statistika — ixcham karta, boʻsh kartalar oʻrniga bitta gap`, async ({ browser }) => {
    const page = await openPanel(browser, { width, height: width === 1440 ? 900 : 844 });
    await open(page, STATS);
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { level: 1, name: "Statistika" })).toBeVisible();
    await expect(page.getByTestId("stats-summary")).toContainText("30 ta: 25 guruhda, 5 guruhsiz");
    await expect(main).toContainText("Du-Chor-Ju 14:00, bu oy 2 marta kelmadi");
    // Uchta va undan kam boʻlsa ochadigan qator yoʻq
    await expect(main.getByRole("button", { name: /^Yana / })).toHaveCount(0);
    await expect(main).toContainText("Bu oy hali maʼlumot yoʻq: qiyin mavzular, sinov natijalari, eng yaxshi natijalar.");
    for (const gone of ["Qiyin mavzular", "Sinov natijalari", "Eng yaxshi natijalar"]) await expect(main.getByRole("heading", { name: gone })).toHaveCount(0);
    await expect(main.getByRole("heading", { name: "Haftalik faollik" })).toBeVisible();
    await expect(main).not.toContainText(/offline|mock|Yangi guruh/i);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `${SHOTS}/umumiy-${width}.png`, fullPage: width === 1440 });

    await expect(main.getByRole("button", { name: /Oldingi oy|Keyingi oy/ })).toHaveCount(0);

    await main.getByRole("radio", { name: "Toʻlovlar tahlili" }).click();
    await settle(page);
    await expect(page).toHaveURL(/tab=pay/);
    // Faqat son va diagramma: qarzdorlar roʻyxati va tugmalari Toʻlovlarda
    const [paid, who, days] = [page.getByTestId("pay-total"), page.getByTestId("pay-who"), page.getByTestId("pay-days")];
    await expect
      .poll(async () => plain(await paid.textContent()))
      .toBe("Toʻlandi63%3 800 000 soʻm6 000 000 danQoldi2 200 000 soʻmPrognoz, oy oxirigacha6 000 000 soʻm");
    await expect(who.getByRole("img")).toHaveAttribute("aria-label", "Toʻlagan 7 ta, Qisman 1 ta, Qarzdor 4 ta");
    expect(plain(await who.textContent())).toContain("Qisman300 000 soʻm toʻlagan, 200 000 qoldi1 ta");
    await expect(who.getByRole("link", { name: /^Qarzdor/ })).toHaveAttribute("href", new RegExp(`/tolovlar\\?filter=DEBTOR&month=${TODAY.slice(0, 7)}$`));
    await expect(page.getByTestId("pay-groups")).toContainText("3,8 tushdi, 2,2 qoldi");
    await expect(page.getByTestId("pay-groups").getByRole("link", { name: /9:00/ })).toHaveAttribute("href", /group=Du-Chor-Ju\+9%3A00.*filter=DEBTOR/);
    await expect(main.getByRole("heading", { name: /Oldingi oylar|Online obunalar/ })).toHaveCount(0);
    expect(plain(await days.textContent())).toContain("Eng koʻpi 8-");
    // Ustun bosilsa oʻsha kun, qayta bosilsa qaytadi
    const bar = days.locator("[data-day='14'] > span").last();
    for (const text of [": 500 000 soʻm", "Eng koʻpi"]) {
      await bar.scrollIntoViewIfNeeded();
      const box = await bar.boundingBox();
      await page.mouse.click((box?.x ?? 0) + (box?.width ?? 0) / 2, (box?.y ?? 0) + 4);
      await expect.poll(async () => plain(await days.textContent())).toContain(text);
    }
    expect(await messy(page)).toEqual([]);
    await expect(main.getByRole("button", { name: /eslat|Toʻladi|Sababi|Qoʻngʻiroq/ })).toHaveCount(0);
    await expect(main).not.toContainText(/offline/i);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `${SHOTS}/tolov-${width}.png`, fullPage: true });
    await page.context().close();
  });
}

for (const width of [320, 375, 1440]) {
  test(`${width}: 20 ta «Eʼtibor kerak» va 12 ta guruh: birinchi uchtasi, qolgani «Yana» ichida`, async ({ browser }) => {
    const page = await openPanel(browser, { width, height: 844 });
    await open(page, LONG, {
      ...crowded(),
      offline: {
        ...crowded().offline,
        groups: [...crowded().offline.groups, ...crowded().offline.groups].slice(0, 12).map((g, i) => ({ ...g, groupId: `x${i}` })),
      },
    });
    const main = page.getByRole("main");
    const card = (name: string) => main.locator("section").filter({ has: page.getByRole("heading", { name, exact: true }) });
    for (const [name, all] of [
      ["Eʼtibor kerak", 20],
      ["Guruhlar davomati", 12],
      ["Qiyin mavzular", 6],
      ["Eng yaxshi natijalar", 5],
    ] as const) {
      const c = card(name);
      await expect(c.getByRole("listitem")).toHaveCount(3);
      if (all === 20) await expect(c).toContainText("Eʼtibor kerak20 ta");
      const more = c.getByRole("button", { name: `Yana ${all - 3} ta` });
      if (all === 20 && width !== 1440) await page.screenshot({ path: `${SHOTS}/uzun-${width}.png` });
      await more.click();
      await expect(c.getByRole("listitem")).toHaveCount(all);
      expect(await overflow(page)).toBeLessThanOrEqual(0);
      await c.getByRole("button", { name: "Yigʻish" }).click();
      await expect(c.getByRole("listitem")).toHaveCount(3);
      await expect(more).toBeInViewport();
    }
    await page.screenshot({ path: `${SHOTS}/uzun-toliq-${width}.png`, fullPage: true });
    await main.getByRole("radio", { name: "Toʻlovlar tahlili" }).click();
    const groups = page.getByTestId("pay-groups");
    await expect(groups.getByRole("listitem")).toHaveCount(3);
    await expect(groups).toContainText(/Yana 9 ta.*Jami/);
    await groups.getByRole("button", { name: "Yana 9 ta" }).click();
    await expect(groups.getByRole("listitem")).toHaveCount(12);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    expect(await messy(page)).toEqual([]);
    await groups.getByRole("button", { name: "Yigʻish" }).click();
    await page.screenshot({ path: `${SHOTS}/uzun-tahlil-${width}.png`, fullPage: true });
    await page.context().close();
  });
}

test("statistika: maʼlumot chiqsa kartalar qaytadi", async ({ browser }) => {
  const page = await openPanel(browser, { width: 320, height: 844 });
  await open(page, FULL);
  const main = page.getByRole("main");
  for (const name of ["Qiyin mavzular", "Sinov natijalari", "Eng yaxshi natijalar"]) await expect(main.getByRole("heading", { name })).toBeVisible();
  await expect(main).not.toContainText("Bu oy hali maʼlumot yoʻq");
  await expect(page.getByTestId("stats-summary")).toContainText("30 ta: 25 guruhda, 2 online, 5 guruhsiz, 3 koʻrib chiqilmagan");
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  await page.screenshot({ path: `${SHOTS}/toliq-320.png`, fullPage: true });
  await page.context().close();
});

for (const width of [320, 360, 375, 393, 412, 430, 1440]) {
  test(`${width}: davr tanlanadi, «Qoʻlingizda qoldi» shu davrdan`, async ({ browser }) => {
    const page = await openPanel(browser, { width, height: width === 1440 ? 900 : 844 });
    const asked = await open(page, WITH_EXPENSES);
    const main = page.getByRole("main");
    const detail = page.getByTestId("income-detail");
    const shot = (name: string) => page.screenshot({ path: `${SHOTS}/${name}-${width}.png`, fullPage: name !== "davr" });
    await expect(main).toContainText(rangeTitle(THIS, TODAY));
    await expect.poll(async () => plain(await detail.textContent())).toContain("Ijara− 400 000 soʻmQoʻlingizda qoldi2 100 000 soʻm");
    await expect(main).toContainText("Oxirgi 6 oy");
    const card = page.getByTestId("stats-income");
    await expect(card.getByRole("link", { name: /^Kim toʻlagan/ })).toContainText("12 tadan 7 tasi toʻlagan2,2 mln qoldi");
    expect(await messy(page)).toEqual([]);
    await shot("shu-oy");

    await main.getByRole("radio", { name: "Boshqa davr" }).click();
    const sheet = page.getByRole("dialog", { name: "Davrni belgilang" });
    await sheet.getByRole("button", { name: /^Boshi/ }).click();
    await sheet.getByRole("button", { name: "Oldingi oy" }).click();
    await sheet.getByRole("button", { name: /, 1-/ }).click();
    await sheet.getByRole("button", { name: /^Oxiri/ }).click();
    await expect(sheet.getByRole("button", { name: "Keyingi oy" })).toBeDisabled();
    await shot("davr");
    await sheet.getByRole("button", { name: "Koʻrsatish" }).click();
    await expect(sheet).toHaveCount(0);

    const title = rangeTitle({ from: `${PREV}-01`, to: TODAY }, TODAY);
    await expect(main.getByRole("radio", { name: "Boshqa davr" })).toBeChecked();
    await expect(main).toContainText("Tanlangan davr");
    await expect(detail).toContainText(title);
    await expect.poll(async () => plain(await detail.textContent())).toContain("Qoʻlingizda qoldi6 400 000 soʻm");
    expect(asked.at(-1)).toBe(`from=${PREV}-01&to=${TODAY}`);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await shot("tanlangan");

    // Ustun bosilsa oʻsha oy, qayta bosilsa butun davr
    const bar = page.getByTestId("stats-income").getByRole("button", { name: /: jami/ });
    expect(plain(await bar.first().getAttribute("aria-label"))).toMatch(/jami 6 000 000 soʻm, xarajat 1 700 000 soʻm, qoʻlda qolgani 4 300 000 soʻm$/);
    await expect(bar.first()).toHaveText("6 mln1,74,3");
    expect(await messy(page)).toEqual([]);
    await bar.first().dispatchEvent("click");
    await expect(detail).toContainText(rangeTitle({ from: `${PREV}-01`, to: monthBounds(PREV).end }, TODAY));
    await bar.first().dispatchEvent("click");
    await expect(detail).toContainText(title);

    // Davr «Toʻlovlar tahlili»ga ham oʻtadi va qaytganda turadi
    const pay = page.waitForRequest((r) => r.url().includes("/admin/stats/payments?"));
    await main.getByRole("radio", { name: "Toʻlovlar tahlili" }).click();
    expect(new URL((await pay).url()).search).toBe(`?from=${PREV}-01&to=${TODAY}`);
    await settle(page);
    await expect(main).toContainText(title);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await shot("tahlil");
    await main.getByRole("radio", { name: "Umumiy", exact: true }).click();
    await expect(detail).toContainText(title);
    await main.getByRole("radio", { name: "Shu oy" }).click();
    await expect(detail).toContainText(rangeTitle(THIS, TODAY));
    await page.context().close();
  });
}

for (const width of [320, 360, 393, 430, 1440]) {
  test(`${width}: koʻp oy, katta sonlar, koʻp guruh: hech narsa kesilmaydi`, async ({ browser }) => {
    const page = await openPanel(browser, { width, height: 844 });
    const many = Array.from({ length: 14 }, (_, i) => money(addMonths(THIS.from, i - 13).slice(0, 7), i === 3 ? 0 : 61_400_000 + ((i * 5) % 9) * 6_350_000));
    const base = STATS.income;
    const income = base && {
      ...base,
      months: many,
      last6: false,
      expenses: { total: SPENT, months: many.map((_, i) => (i === 5 ? [{ ...SPENT[0], amountUzs: 99_000_000 } as ExpenseSum] : SPENT)) },
    };
    await open(page, { ...STATS, income }, crowded());
    await expect(page.getByTestId("stats-income").getByRole("button", { name: /: jami/ })).toHaveCount(14);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    expect(await messy(page)).toEqual([]);
    await page.getByTestId("stats-income").screenshot({ path: `${SHOTS}/kop-oy-${width}.png` });
    await page.getByRole("main").getByRole("radio", { name: "Toʻlovlar tahlili" }).click();
    await expect(page.getByTestId("pay-online")).toBeVisible();
    await settle(page);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    expect(await messy(page)).toEqual([]);
    await page.screenshot({ path: `${SHOTS}/kop-tahlil-${width}.png`, fullPage: true });
    await page.context().close();
  });
}

for (const width of [320, 390]) {
  test(`${width}: Statistikadan xarajat yozish, oʻzgartirish va toʻxtatish`, async ({ browser }) => {
    // Klaviatura ochiq turgandagi balandlik
    const page = await openPanel(browser, { width, height: 844 });
    const rows: ExpenseRow[] = [];
    const since = `${PREV}-05`;
    const row = { id: "x1", category: "RENT", amount: 400_000, currency: "UZS", provider: null, note: "Xona", amountUzs: 400_000, author: null } as const;
    const sent: { method: string; path: string; body: Record<string, unknown> | null }[] = [];
    await page.route("**/api/admin/finance/expenses**", (r) => {
      const req = r.request();
      const path = new URL(req.url()).pathname.replace("/api/admin/finance/expenses", "");
      if (req.method() === "GET") return r.fulfill({ json: path ? [] : rows });
      sent.push({ method: req.method(), path, body: req.postDataJSON() });
      if (!path) rows.push({ ...row, date: since, repeats: true, since, until: null });
      return r.fulfill({ json: { ok: true } });
    });
    await open(page, STATS);
    const main = page.getByRole("main");
    // Xarajat yoʻq: ayirma qatorlari ham, «Qoʻlingizda qoldi» ham yoʻq
    await expect(page.getByTestId("income-detail")).toContainText("Jami:");
    await expect(page.getByTestId("income-detail")).not.toContainText("Qoʻlingizda qoldi");
    await main.getByRole("button", { name: /^Xarajat qoʻshish/ }).click();
    const add = page.getByRole("dialog", { name: "Xarajat qoʻshish" });
    await add.getByRole("radio", { name: "Ijara" }).click();
    await page.screenshot({ path: `${SHOTS}/xarajat-${width}.png` });
    await add.getByLabel("Summa (soʻm)").fill("400000");
    await page.setViewportSize({ width, height: 480 });
    await add.getByLabel("Izoh").fill("Xona");
    await page.screenshot({ path: `${SHOTS}/xarajat-klaviatura-${width}.png` });
    await add.getByRole("button", { name: /saqlash/ }).click();
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toMatchObject({ method: "POST", body: { category: "RENT", amount: 400_000, currency: "UZS", repeats: true, date: TODAY, note: "Xona" } });
    expect(sent[0]?.body?.key).toBeTruthy();

    await page.setViewportSize({ width, height: 844 });
    await main.getByRole("button", { name: /^Xarajat qoʻshish/ }).click();
    const list = page.getByRole("dialog", { name: "Xarajatlar" });
    await expect(list).toContainText("Har oy 5-kuni, Xona");
    await page.screenshot({ path: `${SHOTS}/xarajatlar-${width}.png` });
    await list.getByRole("button", { name: /^Ijara/ }).click();
    const edit = page.getByRole("dialog", { name: "Xarajatni oʻzgartirish" });
    await expect(edit).toContainText("oldingi oylar oʻzgarmaydi");
    await page.screenshot({ path: `${SHOTS}/xarajat-tahrir-${width}.png` });
    await edit.getByRole("button", { name: "Toʻxtatish" }).click();
    await expect.poll(() => sent.at(-1)).toMatchObject({ method: "POST", path: "/x1/stop", body: { resume: false } });
    await page.getByRole("button", { name: "Qaytarish" }).click();
    await expect.poll(() => sent.at(-1)).toMatchObject({ path: "/x1/stop", body: { resume: true } });
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.context().close();
  });
}
