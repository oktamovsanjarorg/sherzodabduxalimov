import { expect, test } from "@playwright/test";
import { NO_ESSAY_ERROR } from "@onatili/shared";
import { APP_SIZES, overflowX, shot, signUpStudent, sizedPage } from "./app";
import { AI_SCORES, MARKS, TEACHER_SCORES, bandsOf, essay, mockEssays, path, review, samplePng, summary, type Mocks } from "./essay-mocks";

// R-05: Esse (o'quvchi): ro'yxat, 3 qadamli yuborish, kutish/xato/to'lov, natija (maketlar ilova-03..06).

test.use({
  launchOptions: {
    ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
  },
  permissions: ["camera"],
});

test("hali esse yo'q: birinchi esse va talablar, tugma yuborishga olib boradi", async ({ page }) => {
  await signUpStudent(page, "Dilnoza", "/esse");
  const empty = page.getByTestId("essay-empty");
  await expect(empty.getByRole("heading", { name: "Birinchi essengizni yuboring" })).toBeVisible();
  await expect(page.getByText("Milliy sertifikat mezoni boʻyicha: 12 band, 24 ball")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Esse talablari" })).toBeVisible();
  await expect(empty.getByRole("img", { name: /AI taxmini: 12 band/ }).locator("i")).toHaveCount(12);
  await empty.getByRole("button", { name: "Esse yuborish" }).click();
  await expect.poll(() => path(page)).toBe("/esse/yangi");
});

test("ro'yxat: ustoz bahosi siyohda, AI qalamda, kutish va xato belgilari, oxirgi esselar o'rtachasi", async ({ page }) => {
  const teacher = essay({ id: "e1", status: "REVIEWED", mode: "TEACHER", source: "TEACHER", score: { total: 21, max: 24 }, bands: bandsOf(TEACHER_SCORES) });
  const ai = (id: string, scores: number[]) =>
    essay({
      id,
      prompt: `Kitob oʻqish ${id}`,
      status: "AI_CHECKED",
      source: "AI",
      score: { total: scores.reduce((s, x) => s + x, 0), max: 24 },
      bands: bandsOf(scores),
    });
  const list = [
    teacher,
    ai("e2", AI_SCORES),
    essay({ id: "e3", status: "AI_CHECKING", prompt: "Yoshlar chet elda oʻqishi kerakmi?" }),
    essay({ id: "e4", status: "AI_FAILED", prompt: "Ijtimoiy tarmoqlar: foyda va zarar", error: "x" }),
  ].map(summary);
  await mockEssays(page, { list });
  await signUpStudent(page, "Dilnoza", "/esse");
  const rows = page.getByTestId("essay-list").getByRole("listitem");
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0)).toContainText("Ustoz bahosi, bugun");
  await expect(rows.nth(0).getByRole("img", { name: "Ustoz bahosi: 21 / 24" })).toHaveAttribute("data-variant", "ink");
  await expect(rows.nth(1)).toContainText("AI taxmini, bugun");
  await expect(rows.nth(1).getByRole("img", { name: /^AI taxmini: \d+,?\d* \/ 24$/ })).toHaveAttribute("data-variant", "ai");
  await expect(rows.nth(2)).toContainText("Tekshirilmoqda");
  await expect(rows.nth(3)).toContainText("Tekshirilmadi");
  const trend = page.getByTestId("essay-trend");
  await expect(trend).toContainText("Oxirgi 2 esse oʻrtachasi");
  await expect(trend).toContainText("Eng zaif band");
  await expect(page.getByText("Bugun yana 2 ta bepul AI tekshiruv")).toBeVisible();
  await rows.nth(0).getByRole("link").click();
  await expect.poll(() => path(page)).toBe("/esse/e1");
});

test("yuborish, 3 qadam: mavzu, kamera, kim tekshirsin, AIga yuborish", async ({ page }) => {
  const sent: string[] = [];
  const checking = essay({ id: "new-1", status: "AI_CHECKING", pages: 1, prompt: "Kitob oʻqish odat boʻlishi kerakmi?" });
  await mockEssays(page, { detail: checking, list: [] });
  await page.route("**/api/essays", (r) => {
    if (r.request().method() !== "POST") return r.fallback();
    sent.push(r.request().postData() ?? "");
    return r.fulfill({ json: { ...checking, status: "DRAFT", pages: 0 } });
  });
  await page.route("**/api/essays/new-1/pages", (r) => r.fulfill({ json: { ...checking, status: "DRAFT" } }));
  await page.route("**/api/essays/new-1/finish", (r) => r.fulfill({ json: checking }));
  await signUpStudent(page, "Dilnoza", "/esse/yangi");

  // 1. Mavzu: ustoz bergan mavzu bir bosishda; yozilgan (written) mavzu taklif qilinmaydi
  await expect(page.getByRole("img", { name: "3 qadamdan 1-qadam" })).toBeVisible();
  const next = page.getByRole("button", { name: "Varaqni suratga olish" });
  await expect(next).toBeDisabled();
  const topics = page.getByTestId("essay-topics");
  await expect(topics.getByRole("listitem")).toHaveCount(1);
  await topics.getByRole("button", { name: /Kitob oʻqish/ }).click();
  await expect(page.getByLabel("Esse mavzusi")).toHaveValue("Kitob oʻqish odat boʻlishi kerakmi?");
  await next.click();

  // 2. Varaqlar: kamera o'zi ochiladi
  await page.getByRole("button", { name: "Suratga olish", exact: true }).click();
  await page.getByRole("button", { name: "Qabul qilish" }).click();
  await page.getByRole("button", { name: "Tayyor (1)" }).click();
  await expect(page.getByRole("img", { name: "3 qadamdan 2-qadam" })).toBeVisible();
  await expect(page.getByTestId("photo-picker").getByRole("img", { name: "1-varaq" })).toBeVisible();
  await page.getByRole("button", { name: "Davom etish" }).click();

  // 3. Kim tekshirsin: AI tanlangan, ustoz narxi ko'rinadi
  await expect(page.getByRole("heading", { name: "Kim tekshirsin?" })).toBeVisible();
  await expect(page.getByRole("radio", { name: /AI/ })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("radio", { name: /Ustoz/ })).toContainText("25 000");
  await page.getByRole("button", { name: "AIʼga yuborish" }).click();
  await expect.poll(() => path(page)).toBe("/esse/new-1");
  await expect(page.getByTestId("essay-waiting")).toContainText("Qoʻlyozmangiz oʻqilmoqda");
  expect(JSON.parse(sent[0])).toMatchObject({ mode: "AI", prompt: "Kitob oʻqish odat boʻlishi kerakmi?" });
});

test("matnni telefonda yozish: kamida 30 so'z, ustoz tanlanmaydi", async ({ page }) => {
  await mockEssays(page, { list: [] });
  await signUpStudent(page, "Dilnoza", "/esse/yangi");
  await page.getByLabel("Esse mavzusi").fill("Kitob — bilim manbai");
  await page.getByRole("button", { name: "Matnni shu yerda yozish" }).click();
  const send = page.getByRole("button", { name: "Davom etish" });
  await expect(send).toBeDisabled();
  await page.getByLabel("Esse matni").fill("soʻz ".repeat(12));
  await expect(page.getByText("12 ta soʻz (kamida 30)")).toBeVisible();
  await page.getByLabel("Esse matni").fill("soʻz ".repeat(40));
  await send.click();
  await expect(page.getByRole("radio", { name: /Ustoz/ })).toBeDisabled();
  await expect(page.getByRole("radio", { name: /Ustoz/ })).toContainText("varaq rasmi kerak");
  await expect(page.getByRole("radio", { name: /AI/ })).toHaveAttribute("aria-checked", "true");
});

test("AI kutmoqda: sahifani yopsa ham natija botda keladi, bekor qilish bor", async ({ page }) => {
  await mockEssays(page, { detail: essay({ status: "AI_CHECKING" }), png: await samplePng(page) });
  await signUpStudent(page, "Dilnoza", "/esse/essay-1");
  const w = page.getByTestId("essay-waiting");
  await expect(w).toContainText("Qoʻlyozmangiz oʻqilmoqda…");
  await expect(w).toContainText("Sahifani yopsangiz ham natija bot orqali keladi");
  await expect(page.getByRole("button", { name: "Bekor qilish" })).toBeVisible();
});

test("B-07: AI xato bergan esse — har holatda aniq keyingi qadam", async ({ page }) => {
  // Rasmda esse yo'q: yangi suratga olish
  await mockEssays(page, { detail: essay({ status: "AI_FAILED", error: NO_ESSAY_ERROR }), png: await samplePng(page) });
  await signUpStudent(page, "Dilnoza", "/esse/essay-1");
  await expect(page.getByTestId("essay-failed")).toHaveAttribute("data-kind", "no-essay");
  await expect(page.getByText("Rasmda esse matni koʻrinmadi.")).toBeVisible();
  await expect(page.getByText("Qanday olish kerak")).toBeVisible();
  await expect(page.getByRole("button", { name: "Esseni oʻchirish" })).toBeVisible();
  await page.getByRole("button", { name: "Qayta suratga olish" }).click();
  await expect.poll(() => path(page)).toBe("/esse/yangi");
  // Mavzu saqlangan: ikkinchi qadam (varaqlar)
  await expect(page.getByRole("img", { name: "3 qadamdan 2-qadam" })).toBeVisible();
});

test("B-07: boshqa xato — qayta urinish yoki ustozga yuborish (mavzu bilan)", async ({ page }) => {
  await mockEssays(page, { detail: essay({ status: "AI_FAILED", error: "AI javob bermadi" }), png: await samplePng(page) });
  let retried = 0;
  await page.route("**/api/essays/essay-1/retry", (r) => {
    retried++;
    return r.fulfill({ json: essay({ status: "AI_CHECKING" }) });
  });
  await signUpStudent(page, "Dilnoza", "/esse/essay-1");
  await expect(page.getByTestId("essay-failed")).toHaveAttribute("data-kind", "error");
  await expect(page.getByTestId("essay-failed")).toContainText("AI javob bermadi");
  await page.getByRole("button", { name: "Qayta urinish" }).click();
  await expect.poll(() => retried).toBe(1);
  await page.goto(page.url());
  await page.getByRole("button", { name: "Ustozga yuborish" }).click();
  await expect.poll(() => path(page)).toBe("/esse/yangi");
  await expect(page.getByRole("img", { name: "3 qadamdan 2-qadam" })).toBeVisible();
});

test("ustozga yuborilgan: to'lov, karta nusxalanadi, chek yuboriladi", async ({ page }) => {
  await mockEssays(page, { detail: essay({ mode: "TEACHER", status: "AWAITING_PAYMENT", priceUzs: 25000 }), png: await samplePng(page) });
  let paid = 0;
  await page.route("**/api/billing/payments?*", (r) => {
    paid++;
    return r.fulfill({ json: { id: "p1" } });
  });
  await signUpStudent(page, "Dilnoza", "/esse/essay-1");
  await expect(page.getByText(/Kartaga 25.000.soʻm oʻtkazing/)).toBeVisible();
  await expect(page.getByText("8600 1234 5678 4417")).toBeVisible();
  const send = page.getByRole("button", { name: "Chekni yuborish" });
  await expect(send).toBeDisabled();
  await page.locator('input[type="file"]').setInputFiles({ name: "chek.png", mimeType: "image/png", buffer: await samplePng(page) });
  await expect(send).toBeEnabled();
  await expect(page.getByRole("img", { name: "Chek" })).toBeVisible();
  await send.click();
  await expect.poll(() => paid).toBe(1);
});

test("natija: AI taxmini qalamda, ustozga yuborish taklifi; varaq belgilari", async ({ page }) => {
  const d = essay({
    status: "AI_CHECKED",
    source: "AI",
    score: { total: 17.5, max: 24 },
    bands: bandsOf(AI_SCORES),
    reviews: [review("AI", AI_SCORES, { annotations: { pages: [MARKS, { strokes: [], marks: [] }], text: [] } })],
  });
  await mockEssays(page, { detail: d, png: await samplePng(page) });
  await signUpStudent(page, "Dilnoza", "/esse/essay-1");
  const score = page.getByTestId("essay-score");
  await expect(score).toHaveAttribute("data-source", "AI");
  await expect(score.getByRole("img", { name: "AI taxmini: 17,5 / 24" })).toHaveAttribute("data-variant", "ai");
  await expect(score).toContainText("Fikringiz aniq");
  await expect(page.getByRole("button", { name: "Aniq baho uchun ustozga yuborish, 25 000 soʻm" })).toBeVisible();
  await expect(page.getByTestId("essay-tips")).toContainText("Keyingi esse uchun 1 maslahat");
  await expect(page.getByTestId("essay-criteria")).toContainText("Bandlar boʻyicha");
  await expect(page.getByText("xech qachon")).toBeVisible();
  const sheets = page.getByTestId("essay-sheets");
  await expect(sheets).toContainText("AI belgilagan xatolar");
  await expect(sheets).toContainText("2 ta xato belgilangan");
  await expect(sheets.getByRole("button", { name: /1-varaq, ustoz belgilagan 2 ta xato: punktuatsiya, imlo/ })).toBeVisible();
  await page.getByRole("button", { name: "Aniq baho uchun ustozga yuborish, 25 000 soʻm" }).click();
  await expect.poll(() => path(page)).toBe("/esse/yangi");
});

test("natija: ustoz bahosi siyohda, ustoz so'zi, AI bilan farq", async ({ page }) => {
  const d = essay({
    mode: "TEACHER",
    status: "REVIEWED",
    source: "TEACHER",
    score: { total: 21, max: 24 },
    bands: bandsOf(TEACHER_SCORES),
    reviews: [review("AI", AI_SCORES), review("TEACHER", TEACHER_SCORES)],
    annotations: { pages: [MARKS, { strokes: [], marks: [] }], text: [] },
  });
  await mockEssays(page, { detail: d, png: await samplePng(page) });
  await signUpStudent(page, "Dilnoza", "/esse/essay-1");
  const score = page.getByTestId("essay-score");
  await expect(score).toHaveAttribute("data-source", "TEACHER");
  await expect(score.getByRole("img", { name: "Ustoz bahosi: 21 / 24" })).toHaveAttribute("data-variant", "ink");
  await expect(page.locator('figure[data-variant="ink"]').first()).toContainText("Sherzod Abduxalimov");
  await expect(page.getByTestId("essay-diff")).toContainText("Ustoz 3,5 ball koʻp qoʻydi");
  await expect(page.getByTestId("essay-sheets")).toContainText("Ustoz belgilagan xatolar");
  // Ustoz baholagach, "ustozga yuborish" taklifi yo'q
  await expect(page.getByRole("button", { name: /Aniq baho uchun ustozga/ })).toHaveCount(0);
});

for (const size of APP_SIZES) {
  test(`Esse ${size.name}px: hamma holat, hech narsa chetdan chiqmaydi`, async ({ browser }) => {
    test.setTimeout(150_000);
    const fixtures: [string, Mocks, string][] = [
      ["bosh", {}, "/esse"],
      [
        "royxat",
        {
          list: [
            essay({ id: "e1", status: "REVIEWED", mode: "TEACHER", source: "TEACHER", score: { total: 21, max: 24 }, bands: bandsOf(TEACHER_SCORES) }),
            essay({ id: "e2", prompt: "Kitob oʻqish odat boʻlishi kerakmi?", source: "AI", score: { total: 17.5, max: 24 }, bands: bandsOf(AI_SCORES) }),
            essay({ id: "e3", status: "AI_CHECKING", prompt: "Yoshlar chet elda oʻqishi kerakmi?" }),
          ].map(summary),
        },
        "/esse",
      ],
      ["yangi-mavzu", { list: [] }, "/esse/yangi"],
      ["kutish", { detail: essay({ status: "AI_CHECKING" }) }, "/esse/essay-1"],
      ["xato", { detail: essay({ status: "AI_FAILED", error: NO_ESSAY_ERROR }) }, "/esse/essay-1"],
      ["tolov", { detail: essay({ mode: "TEACHER", status: "AWAITING_PAYMENT", priceUzs: 25000 }) }, "/esse/essay-1"],
      [
        "natija-ai",
        {
          detail: essay({
            source: "AI",
            score: { total: 17.5, max: 24 },
            bands: bandsOf(AI_SCORES),
            reviews: [review("AI", AI_SCORES, { annotations: { pages: [MARKS, { strokes: [], marks: [] }], text: [] } })],
          }),
        },
        "/esse/essay-1",
      ],
      [
        "natija-ustoz",
        {
          detail: essay({
            mode: "TEACHER",
            status: "REVIEWED",
            source: "TEACHER",
            score: { total: 21, max: 24 },
            bands: bandsOf(TEACHER_SCORES),
            reviews: [review("AI", AI_SCORES), review("TEACHER", TEACHER_SCORES)],
            annotations: { pages: [MARKS, { strokes: [], marks: [] }], text: [] },
          }),
        },
        "/esse/essay-1",
      ],
    ];
    for (const [name, mocks, url] of fixtures) {
      const page = await sizedPage(browser, size);
      await mockEssays(page, { ...mocks, png: await samplePng(page) });
      await signUpStudent(page, "Dilnoza", url);
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(300);
      expect(await overflowX(page), name).toBeLessThanOrEqual(0);
      await shot(page, "r05", `${name}-${size.name}`);
      await page.context().close();
    }
  });
}

test("bepul esse ishlatilgan: yangi esse o'rniga keyingi qadam, to'g'ridan-to'g'ri havolada ham", async ({ page }) => {
  await mockEssays(page, { list: [summary(essay({ id: "e1" }))], config: { aiTrialUsed: true, teacherPriceUzs: null } });
  await signUpStudent(page, "Dilnoza", "/esse");
  const card = page.getByTestId("essay-trial-used");
  await expect(card).toBeVisible();
  await expect(page.getByRole("button", { name: "Yangi esse" })).toHaveCount(0);
  await expect(page.getByText(/bepul AI tekshiruv/)).toHaveCount(0);
  await shot(page, "trial", "esse-sinov-ishlatilgan");
  await card.getByRole("button", { name: "Qadamlarni koʻrish" }).click();
  await expect.poll(() => path(page)).toBe("/");
});

test("bepul esse ishlatilgan, ustoz tekshiruvi yoqilgan: pullik yuborish ochiq, matn yozish yo'q", async ({ page }) => {
  await mockEssays(page, { list: [summary(essay({ id: "e1" }))], config: { aiTrialUsed: true } });
  await signUpStudent(page, "Dilnoza", "/esse");
  const card = page.getByTestId("essay-trial-used");
  await expect(card.getByRole("button", { name: "Qadamlarni koʻrish" })).toBeVisible();
  await shot(page, "trial", "esse-sinov-ustozga");
  await card.getByRole("button", { name: /^Ustozga yuborish, 25/ }).click();
  await expect.poll(() => path(page)).toBe("/esse/yangi");
  await page.getByRole("textbox").fill("Kitob oʻqish foydasi");
  await expect(page.getByRole("button", { name: "Varaqni suratga olish" })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Matnni shu yerda yozish" })).toHaveCount(0);
});
