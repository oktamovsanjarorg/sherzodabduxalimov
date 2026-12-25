import type { AdminParentLink } from "@onatili/shared";
import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { goTo, openPanel, settle } from "./panel";

// Ota-onalar (panel-13) va qolgan sahifalar: sarlavha serif, izoh bitta qisqa qator, eski soʻzlar yoʻq

const link = (id: string, parent: string, student: string, over: Partial<AdminParentLink> = {}): AdminParentLink => ({
  id,
  status: "PENDING",
  relation: "ona",
  phone: "+998910002010",
  flags: [],
  createdAt: "2026-12-25T12:44:00.000Z",
  reviewedAt: null,
  reviewedBy: null,
  rejectReason: null,
  parent: { id: `p-${id}`, name: parent, username: null, telegramId: "1" },
  student: { userId: `s-${id}`, name: student, username: null, phone: "+998900001010", telegramId: "2", groupName: "Du-Chor-Ju 14:00" },
  ...over,
});
const LINKS: Record<string, AdminParentLink[]> = {
  PENDING: [
    link("1", "Oydin Hamidova", "Kamola Hamidova"),
    link("2", "Sherali Berdiyev", "Islom Berdiyev", { relation: "Otasi", flags: ["same_phone", "many_children"] }),
    link("3", "Abdurahmonjon Abdullajonov-Xudoyberganov", "Muhammadyusufxon Abdullajonov-Xudoyberganov", { relation: null, phone: null }),
  ],
  APPROVED: [link("4", "Nargiza Saidova", "Nigora Saidova", { status: "APPROVED", reviewedBy: "Nodira Karimova", reviewedAt: "2026-12-24T09:10:00.000Z" })],
  REJECTED: [link("5", "Olim Norov", "Otabek Norov", { status: "REJECTED", relation: "amaki", rejectReason: "Bu odam ota-onasi emas" })],
};
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const width of [320, 390, 1440]) {
  test(`${width}: ota-onalar — soʻrov, tasdiqlash va rad etish`, async ({ browser }) => {
    mkdirSync("e2e/.results/parents", { recursive: true });
    const page = await openPanel(browser, { width, height: width === 1440 ? 900 : 844 });
    const sent: string[] = [];
    await page.route("**/api/admin/parent-links?**", (r) => r.fulfill({ json: LINKS[new URL(r.request().url()).searchParams.get("status") ?? ""] ?? [] }));
    await page.route("**/api/admin/parent-links/*/*", (r) => {
      sent.push(`${new URL(r.request().url()).pathname.replace(/.*parent-links\//, "")} ${r.request().postData() ?? ""}`);
      return r.fulfill({ json: { ok: true } });
    });
    await settle(page);
    await goTo(page, "/ota-onalar");
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { level: 1, name: "Ota-onalar" })).toBeVisible();
    await expect(main).toContainText("3 ta soʻrov kutmoqda");
    const card = page.getByTestId("parent-link");
    await expect(card.nth(0)).toContainText("Kamola Hamidovaning onasi, Du-Chor-Ju 14:00");
    await expect(card.nth(1)).toContainText("Islom Berdiyevning otasi");
    await expect(card.nth(1)).toContainText("Ota-ona raqami oʻquvchining raqami bilan bir xil");
    await expect(card.nth(2)).toContainText("Telefon raqami yoʻq");
    await expect(card.nth(0).getByRole("link", { name: /Qoʻngʻiroq/ })).toHaveAttribute("href", "tel:+998910002010");
    await expect(main).not.toContainText("username");
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    // Uchala chip yonga surmasdan sigʻadi
    expect(await main.getByRole("radiogroup").evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `e2e/.results/parents/kutmoqda-${width}.png` });

    await card.nth(0).getByRole("button", { name: "Tasdiqlash" }).click();
    await expect.poll(() => sent.at(-1)).toMatch(/^1\/approve/);

    await card.nth(1).getByRole("button", { name: "Rad etish" }).click();
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByRole("button", { name: "Rad etish", exact: true })).toBeDisabled();
    await sheet.getByRole("button", { name: "Qoʻngʻiroqqa javob bermadi" }).click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: `e2e/.results/parents/rad-${width}.png` });
    await sheet.getByRole("button", { name: "Rad etish", exact: true }).click();
    await expect.poll(() => sent.at(-1)).toContain("Qoʻngʻiroqqa javob bermadi");
    await expect(sheet).toHaveCount(0);

    await main.getByRole("radio", { name: "Tasdiqlangan" }).click();
    await expect(card).toContainText("Tasdiqladi: Nodira Karimova");
    await expect(card.getByRole("button", { name: "Bekor qilish" })).toBeVisible();
    await main.getByRole("radio", { name: "Rad etilgan" }).click();
    await expect(card).toContainText("Rad etilgan: Bu odam ota-onasi emas");
    await expect(card).toContainText("Otabek Norovning yaqini");
    await page.screenshot({ path: `e2e/.results/parents/radetilgan-${width}.png` });
    await main.getByPlaceholder("Oʻquvchi yoki ota-ona ismi, telefoni").fill("yoʻqodam");
    await expect(main).toContainText("Topilmadi");
    await page.context().close();
  });
}

const REST = [
  ["/elonlar", "Eʼlonlar"],
  ["/elonlar/yangi", "Yangi eʼlon"],
  ["/hisob-kitob", "Hisob-kitob"],
  ["/kontent", "Darslar"],
  ["/kontent/testlar", "Testlar"],
  ["/kontent/savollar", "Savollar banki"],
  ["/xodimlar", "Xodimlar"],
  ["/narxlar", "Tariflar va karta"],
  ["/ochirilganlar", "Oʻchirilganlar"],
  ["/zaxira", "Zaxira nusxalari"],
  ["/korish-rejimi", "Koʻrish rejimi"],
] as const;

for (const width of [320, 390, 1440]) {
  test(`${width}: qolgan sahifalar — serif sarlavha, izoh koʻpi bilan ikki qator, eski soʻzlar yoʻq`, async ({ browser }) => {
    test.setTimeout(90_000);
    mkdirSync("e2e/.results/rest", { recursive: true });
    const page = await openPanel(browser, { width, height: width === 1440 ? 900 : 844 });
    await settle(page);
    const problems: string[] = [];
    for (const [path, title] of REST) {
      await goTo(page, path);
      const h1 = page.getByRole("main").getByRole("heading", { level: 1, name: title });
      await expect(h1, path).toBeVisible();
      const head = await h1.evaluate((el) => ({ font: getComputedStyle(el).fontFamily, sub: el.nextElementSibling?.getBoundingClientRect().height ?? 0 }));
      if (!/Brygada/.test(head.font)) problems.push(`${path}: sarlavha shrifti ${head.font}`);
      if (head.sub > 42) problems.push(`${path}: izoh ${head.sub}px`);
      const text = await page.getByRole("main").innerText();
      for (const old of ["Korzinka", "Offline test", "**qalin**", "__kursiv__"]) if (text.includes(old)) problems.push(`${path}: «${old}»`);
      if ((await overflow(page)) > 0) problems.push(`${path}: yonga suriladi`);
      await page.screenshot({ path: `e2e/.results/rest/${path.slice(1).replace("/", "-")}-${width}.png` });
    }
    await page.context().close();
    expect(problems, problems.join("\n")).toEqual([]);
  });
}
