import { expect, test } from "@playwright/test";
import { ADMIN, NEWCOMERS, sideScroll, studentsPage } from "./students-mock";

// Panel «O'quvchilar» (panel-7-v2, 7a) va «Ko'rib chiqish» (panel-8, 8a)

const PHONES = [320, 390];
const shot = (name: string) => `e2e/.results/students/${name}.png`;

for (const width of PHONES) {
  test(`${width}: bitta tanlash qatori, oyna, alifbo tartibi va belgilar`, async ({ browser }) => {
    const { ctx, page } = await studentsPage(browser, width);
    await page.goto(`${ADMIN}/oquvchilar`);
    const picker = page.getByRole("button", { name: /Barcha oʻquvchilar\s*12/ });
    await expect(picker).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("link", { name: "5 yangi" })).toBeVisible();
    await expect(page.getByRole("link", { name: "2 ota-ona" })).toBeVisible();
    const names = page.locator("li a[href*='/oquvchilar/s']");
    await expect(names).toHaveCount(12);
    await expect(names.nth(0)).toContainText("Abdurahmonova Shaxrizoda");
    await expect(names.nth(1)).toContainText(/Akmal Joʻrayev.*Du-Chor-Ju 9:00.*Qarzdor/);
    await expect(names.nth(3)).toContainText("Guruhsiz");
    await expect(page.getByRole("link", { name: /Lola Sattorova/ })).toContainText(/Online.*Obunasi tugagan/);
    expect(await sideScroll(page)).toBe(0);
    await page.screenshot({ path: shot(`royxat-${width}`) });

    await picker.click();
    const sheet = page.getByRole("dialog", { name: "Kimlar koʻrinsin?" });
    await expect(sheet.getByRole("radio")).toHaveCount(8);
    await expect(sheet.getByRole("radio", { name: /Barcha oʻquvchilar/ })).toBeChecked();
    await page.screenshot({ path: shot(`tanlash-${width}`) });
    await sheet.getByRole("radio", { name: /Online oʻquvchilar/ }).click();
    await expect(sheet).toHaveCount(0);
    await expect(page).toHaveURL(/group=online/);
    await expect(names).toHaveCount(2);
    await ctx.close();
  });
}

test("390: qidiruv tanlovdan qat'i nazar ota-onani ham topadi; ota-ona oynasi", async ({ browser }) => {
  const { ctx, page } = await studentsPage(browser, 390);
  await page.goto(`${ADMIN}/oquvchilar?group=g3`);
  await page.getByPlaceholder("Oʻquvchi yoki ota-ona: ism, telefon").fill("allayarov");
  await expect(page.getByRole("link", { name: /Dilnoza Allayarova/ })).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: /Botir Allayarov/ }).click();
  const sheet = page.getByRole("dialog", { name: "Botir Allayarov" });
  await expect(sheet.getByRole("link", { name: /Dilnoza Allayarova/ })).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Xabar yozish" })).toBeVisible();
  await page.screenshot({ path: shot("ota-ona-390") });
  await ctx.close();
});

test("390: «+» va «⋯» oynalari; qo'shishda faqat ism majburiy", async ({ browser }) => {
  const { ctx, page, sent } = await studentsPage(browser, 390);
  await page.goto(`${ADMIN}/oquvchilar?group=g2`);
  await page.getByRole("button", { name: "Yana amallar" }).click({ timeout: 30_000 });
  const more = page.getByRole("dialog", { name: "Yana" });
  for (const t of ["Roʻyxat bilan kiritish", "Guruhlar", "Excelga yuklash"]) await expect(more.getByRole("button", { name: t })).toBeVisible();
  await page.screenshot({ path: shot("yana-390") });
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Oʻquvchi qoʻshish" }).click();
  const add = page.getByRole("dialog", { name: "Oʻquvchi qoʻshish" });
  await expect(add.getByLabel("Guruh")).toHaveValue("g2");
  await expect(add.getByLabel("Guruh").locator("option").first()).toHaveText("Guruhsiz");
  await expect(add.getByRole("button", { name: "Qoʻshish" })).toBeDisabled();
  await add.getByLabel("Ism", { exact: true }).fill("Aziz");
  await add.getByRole("button", { name: /Qoʻshimcha/ }).click();
  await add.getByLabel("Ota-ona telefoni").fill("90 000 50 00");
  await page.screenshot({ path: shot("qoshish-390") });
  await add.getByRole("button", { name: "Qoʻshish" }).click();
  await expect.poll(() => sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({
    path: "/admin/students",
    body: { firstName: "Aziz", lastName: null, phone: null, groupId: "g2", contacts: [{ relation: "Onasi", phone: "90 000 50 00", name: null }] },
  });
  await ctx.close();
});

test("1440: ro'yxat chapda, jadval, tugmalar ochiq", async ({ browser }) => {
  const { ctx, page } = await studentsPage(browser, 1440);
  await page.goto(`${ADMIN}/oquvchilar`);
  await expect(page.getByRole("radio", { name: /Barcha oʻquvchilar/ })).toBeChecked({ timeout: 30_000 });
  for (const t of ["Excel", "Guruhlar", "Roʻyxat bilan", "Oʻquvchi qoʻshish"]) await expect(page.getByRole("button", { name: t })).toBeVisible();
  await expect(page.locator("tbody tr")).toHaveCount(12);
  await expect(page.locator("tbody tr", { hasText: "Akmal Joʻrayev" })).toContainText(/Du-Chor-Ju 9:00\+998 90 000 10 15Qarzdor/);
  expect(await sideScroll(page)).toBe(0);
  await page.screenshot({ path: shot("royxat-1440") });
  await page.getByRole("radio", { name: /Se-Pay-Shan 16:00/ }).click();
  await expect(page.locator("tbody tr")).toHaveCount(2);
  await page
    .locator("tbody tr")
    .first()
    .click({ position: { x: 500, y: 12 } });
  await expect(page).toHaveURL(/\/oquvchilar\/s23/);
  await ctx.close();
});

test("ko'rib chiqadigan ish yo'q bo'lsa blok chiqmaydi, eski so'rovlar «⋯» ichida", async ({ browser }) => {
  const { ctx, page } = await studentsPage(browser, 390, { newcomers: { ...NEWCOMERS, active: [] }, requests: [], duplicates: [] });
  await page.goto(`${ADMIN}/oquvchilar`);
  await expect(page.getByRole("link", { name: /Akmal Joʻrayev/ })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Koʻrib chiqish kerak")).toHaveCount(0);
  await page.getByRole("button", { name: "Yana amallar" }).click();
  await page.getByRole("button", { name: /Eski soʻrovlar va arxiv/ }).click();
  await expect(page).toHaveURL(/korib-chiqish\?tab=old/);
  await expect(page.getByLabel("Oxirgi faollik")).toBeVisible();
  await expect(page.getByText("Jasur Toshmatov")).toBeVisible();
  await ctx.close();
});

for (const width of [...PHONES, 1440]) {
  test(`${width}: ko'rib chiqish — guruhga qo'shish, guruhsiz qoldirish, «⋯» tasdiq so'raydi`, async ({ browser }) => {
    const { ctx, page, sent } = await studentsPage(browser, width);
    await page.goto(`${ADMIN}/oquvchilar`);
    await page.getByRole("link", { name: "5 yangi" }).click({ timeout: 30_000 });
    await expect(page.getByRole("heading", { name: "Koʻrib chiqish" })).toBeVisible();
    await expect(page.getByText("5 yangi oʻquvchi, 2 ota-ona soʻrovi")).toBeVisible();
    const card = page.getByRole("region", { name: "Aziza Toshmatova" });
    await expect(card).toContainText(/\d\d:\d\d da kirdi, hali esse va test yoʻq/);
    await expect(page.getByRole("region", { name: "Doston Yusupov" })).toContainText("1 esse, 2 test");
    expect(await sideScroll(page)).toBe(0);
    await page.screenshot({ path: shot(`korib-chiqish-${width}`), fullPage: true });

    await card.getByRole("button", { name: "Guruhsiz qoldirish" }).click();
    await expect.poll(() => sent.at(-1)).toMatchObject({ path: "/admin/students/n2/accept", body: { groupId: null } });
    await card.getByRole("button", { name: "Guruhga qoʻshish" }).click();
    await page
      .getByRole("dialog", { name: "Qaysi guruhga?" })
      .getByRole("button", { name: /Du-Chor-Ju 14:00/ })
      .click();
    await expect.poll(() => sent.at(-1)).toMatchObject({ path: "/admin/students/n2/accept", body: { groupId: "g2" } });

    const before = sent.length;
    await card.getByRole("button", { name: /yana amallar/ }).click();
    await page.getByRole("button", { name: "Oʻchirish" }).click();
    await expect(page.getByRole("dialog", { name: "Oʻchirilsinmi?" })).toBeVisible();
    expect(sent).toHaveLength(before);
    await page.getByRole("button", { name: "Ha, oʻchirish" }).click();
    await expect.poll(() => sent.at(-1)).toMatchObject({ method: "DELETE", path: "/admin/students/n2" });
    await ctx.close();
  });
}

test("390: birlashtirish — bitta moslik, bir nechta moslik va qo'lda qidirish", async ({ browser }) => {
  const { ctx, page, sent } = await studentsPage(browser, 390);
  await page.goto(`${ADMIN}/oquvchilar/korib-chiqish`);
  const one = page.getByRole("region", { name: "Muslima Raxmonova" });
  await expect(one).toContainText("Roʻyxatingizda shu oʻquvchi bormi?", { timeout: 30_000 });
  await expect(one).toContainText("Muslima Raxmonova, Du-Chor-Ju 14:00. Ismi bir xil");
  await one.getByRole("button", { name: "Birlashtirish" }).click();
  const ask = page.getByRole("dialog", { name: "Birlashtirilsinmi?" });
  await expect(ask).toContainText("Du-Chor-Ju 14:00, davomat va toʻlovlari bor");
  await expect(ask).toContainText("Keyin qaytarib boʻlmaydi");
  expect(sent).toHaveLength(0);
  await page.screenshot({ path: shot("birlashtirish-390") });
  await ask.getByRole("button", { name: "Ha, birlashtirish" }).click();
  await expect.poll(() => sent.at(-1)).toMatchObject({ path: "/admin/students/n1/link", body: { placeholderStudentId: "s50" } });

  // Botga ikkinchi marta kirgan, ikkita mos hisob: avval qaysi biri ekani so'raladi
  const two = page.getByRole("region", { name: "Sardor Aliyev" });
  await expect(two).toContainText("Telefoni bir xil, ismi bir xil");
  await two.getByRole("button", { name: "Birlashtirish" }).click();
  await page
    .getByRole("dialog", { name: "Qaysi oʻquvchi bilan?" })
    .getByRole("button", { name: /^Sardor Aliyev/ })
    .click();
  await expect(ask).toContainText("Ilovaga oldingi Telegram hisobidan kiradi");
  await ask.getByRole("button", { name: "Ha, birlashtirish" }).click();
  await expect.poll(() => sent.at(-1)).toMatchObject({ path: "/admin/students/s60/merge", body: { dropStudentId: "n4" } });

  // Tizim topmagan
  await page
    .getByRole("region", { name: "Aziza Toshmatova" })
    .getByRole("button", { name: /yana amallar/ })
    .click();
  await page.getByRole("button", { name: /Boshqa oʻquvchi bilan birlashtirish/ }).click();
  await page.getByPlaceholder("Ism yoki telefon").fill("gulnora");
  await page.getByRole("button", { name: /Gulnora Ismoilova/ }).click();
  await ask.getByRole("button", { name: "Ha, birlashtirish" }).click();
  await expect.poll(() => sent.at(-1)).toMatchObject({ path: "/admin/students/n2/link", body: { placeholderStudentId: "s12" } });
  await ctx.close();
});

test("390: ikki marta kiritilgan o'quvchi birlashtiriladi", async ({ browser }) => {
  const { ctx, page, sent } = await studentsPage(browser, 390);
  await page.goto(`${ADMIN}/oquvchilar`);
  await page.getByRole("link", { name: "1 oʻquvchi ikki marta kiritilgan" }).click({ timeout: 30_000 });
  await expect(page.getByRole("radio", { name: /Ikki marta/ })).toBeChecked();
  await expect(page.getByText("Siz kiritgan, Du-Chor-Ju 9:00, davomati 12 ta")).toBeVisible();
  await page.getByRole("button", { name: "Birlashtirish" }).click();
  await page.getByRole("button", { name: "Ha, birlashtirish" }).click();
  await expect.poll(() => sent.at(-1)).toMatchObject({ path: "/admin/students/s70/link", body: { placeholderStudentId: "s71" } });
  await ctx.close();
});

test("390: «Tanlash» — bir nechtasini birga, filtrlar", async ({ browser }) => {
  const { ctx, page, sent } = await studentsPage(browser, 390);
  await page.goto(`${ADMIN}/oquvchilar/korib-chiqish`);
  await page.getByRole("button", { name: "Tanlash" }).click({ timeout: 30_000 });
  await page.getByRole("checkbox", { name: "Aziza Toshmatova: belgilash" }).click();
  await page.getByRole("checkbox", { name: "Doston Yusupov: belgilash" }).click();
  await expect(page.getByText("Belgilandi: 2")).toBeVisible();
  await page.screenshot({ path: shot("tanlab-390") });
  // Filtr yashirganlar yuborilmaydi
  await page.getByLabel("Esse").selectOption("yes");
  await expect(page.getByText("Belgilandi: 1")).toBeVisible();
  await page.getByLabel("Esse").selectOption("all");
  await page.getByRole("button", { name: "Guruhsiz qoldirish" }).click();
  await expect.poll(() => sent.at(-1)).toMatchObject({ path: "/admin/students/review-bulk", body: { ids: ["n2", "n3"], action: "none" } });
  await page.getByRole("checkbox", { name: "Faqat takroriylar" }).click();
  await expect(page.getByRole("region")).toHaveCount(1);
  await ctx.close();
});
