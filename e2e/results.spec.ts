import type { MyExternalResult, MyExternalResultDetail } from "@onatili/shared";
import { expect, test, type Page } from "@playwright/test";
import { overflowX, shot, signUpStudent, sizedPage } from "./app";
import { openAsTelegram } from "./telegram";

// «Natijalar» (maket 2, 2026-12-25): tungi rejimda ball chizigʻi, sinov natijasi ichida varaqlar qismi.
// Natijalar javobi testda beriladi (shakli packages/shared MyExternalResult).

const row = (n: number, day: string, score: number, grade: string | null): MyExternalResult => ({
  id: `t${n}`,
  title: `Milliy sinov ${n}`,
  subject: "Ona tili",
  takenAt: `${day}T04:00:00.000Z`,
  correct: 32,
  questionCount: 45,
  score: 32,
  maxScore: 45,
  percent: 71,
  scaledScore: score,
  grade,
  rank: 5,
  participants: 24,
  testOnly: !grade,
});
const ROWS = [
  row(12, "2026-12-22", 64.2, null),
  row(11, "2026-12-15", 50.6, "C+"),
  row(10, "2026-12-08", 50.4, "C+"),
  row(9, "2026-12-01", 50.1, "C+"),
  row(8, "2026-11-24", 49.9, "C"),
];
const DETAIL: MyExternalResultDetail = {
  ...row(11, "2026-12-15", 50.6, "C+"),
  testScore: 55,
  essayScore: 15,
  essayComment: "Xulosa qismi kuchli chiqibdi.",
  essayBands: [],
  essaySpecial: null,
  essayPages: 1,
  essayText: "Kitob insonning eng yaqin doʻsti.",
  essayVoice: null,
  questions: null,
  wrong: 10,
  blank: 3,
  sections: [],
  answers: "c".repeat(32) + "w".repeat(10) + "b".repeat(3),
  avgPercent: 60,
};
const SHEET = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400"><rect width="300" height="400" fill="#fff"/><path d="M30 60h240M30 100h240M30 140h200" stroke="#335"/></svg>`;

async function asStudent(page: Page, dark: boolean) {
  await page.route("**/api/me/external", (r) => r.fulfill({ json: ROWS }));
  await page.route("**/api/me/external/t11", (r) => r.fulfill({ json: DETAIL }));
  await page.route("**/api/me/external/t11/essay-pages/**", (r) => r.fulfill({ contentType: "image/svg+xml", body: SHEET }));
  if (dark)
    // openAsTelegram stub'i yorugʻ rejimda: tungi rejim skript oʻrnatilayotganda almashtiriladi
    await page.addInitScript(() => {
      let tg: { WebApp: { colorScheme: string } } | undefined;
      Object.defineProperty(window, "Telegram", {
        get: () => tg,
        set: (v: { WebApp: { colorScheme: string } }) => {
          v.WebApp.colorScheme = "dark";
          tg = v;
        },
      });
    });
  return signUpStudent(page, "Dilnoza");
}

for (const dark of [false, true])
  test(`Natijalar 320px, ${dark ? "tungi" : "kunduzgi"}: ball chizigʻi koʻrinadi, varaqlar qismi yangi shriftda`, async ({ browser }) => {
    const page = await sizedPage(browser, { width: 320, height: 640, deviceScaleFactor: 2 });
    const name = dark ? "tungi" : "kunduzgi";
    const user = await asStudent(page, dark);
    await openAsTelegram(page, user, "/natijalar");
    const chart = page.getByRole("img", { name: /Umumiy ball oʻsishi/ });
    // Tungi rejimda toʻq yashil karta fonida koʻrinmasdi: ochiq yashil
    await expect(chart.locator("polyline")).toHaveCSS("stroke", dark ? "rgb(95, 200, 178)" : "rgb(13, 74, 66)");
    expect(await overflowX(page)).toBeLessThanOrEqual(0);
    await shot(page, "natijalar", `natijalar-${name}-320`);

    await openAsTelegram(page, user, "/sinov/t11");
    const essay = page.getByTestId("external-essay");
    await expect(essay).toContainText("Esse varaqlari");
    await expect(essay).toContainText("1-varaq · kattalashtirish uchun bosing");
    await expect(essay).not.toContainText("varoq");
    expect(await overflowX(page)).toBeLessThanOrEqual(0);
    await shot(page, "natijalar", `sinov-${name}-320`);
    await essay.getByRole("button", { name: /1-varaq/ }).click();
    const viewer = page.getByRole("dialog", { name: "1-varaq" });
    await expect(viewer).toHaveCSS("font-family", /Onest/);
    await page.context().close();
  });

// Skaner fayli ochiq savollarda (36–49) xato bilan boʻshni ajratmaydi: «boʻsh» deyilsa, xato yozgan oʻquvchiga notoʻgʻri gap boʻladi
for (const dark of [false, true])
  test(`Milliy sinov, ${dark ? "tungi" : "kunduzgi"}: ochiq savol «boʻsh» emas, «toʻgʻri emas»; telefonlarda sigʻadi`, async ({ browser }) => {
    const page = await sizedPage(browser, { width: 320, height: 800, deviceScaleFactor: 2 });
    const answers = `${"c".repeat(20)}${"w".repeat(13)}bb${"c".repeat(6)}${"b".repeat(8)}`;
    const user = await asStudent(page, dark);
    await page.route("**/api/me/external/t11", (r) =>
      r.fulfill({ json: { ...DETAIL, questionCount: 49, maxScore: 49, correct: 26, wrong: 13, blank: 10, answers, essayPages: 0 } }),
    );
    await openAsTelegram(page, user, "/sinov/t11");
    await expect(page.getByText("26 toʻgʻri, 13 xato, 2 boʻsh, 8 ochiq savol toʻgʻri emas")).toBeVisible();
    await expect(page.getByLabel("35-savol: boʻsh")).toBeVisible();
    await expect(page.getByLabel("49-savol: toʻgʻri emas")).toBeVisible();
    await expect(page.getByText("boʻsh yoki toʻgʻri emas — kulrang")).toBeVisible();
    for (const width of [320, 360, 375, 393, 412, 430]) {
      await page.setViewportSize({ width, height: 800 });
      expect(await overflowX(page)).toBeLessThanOrEqual(0);
      await shot(page, "natijalar", `ochiq-${test.info().project.name}-${dark ? "tungi" : "kunduzgi"}-${width}`);
    }
    await page.context().close();
  });
