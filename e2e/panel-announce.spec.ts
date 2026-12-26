import type { AnnounceInput } from "@onatili/shared";
import { expect, test, type Page } from "@playwright/test";
import { dialog, DIR, extras, open, PHONE, send, target, writer } from "./messages";
import { at, post, type Sent } from "./messages-mock";
import { goTo, settle } from "./panel";

// Panel 11: eʼlon yozish, tasdiqlash, tinch soat, qoʻshimchalar va hisobot. Soʻrovlar brauzerda toʻxtatiladi
// (messages-mock.ts): hech kimga xabar ketmaydi.

test("Eʼlon: soni koʻrinadi, tasdiqsiz ketmaydi, «Kimga» eslab qolinadi", async ({ browser }) => {
  const { page, sent } = await open(browser, PHONE, "/elonlar");
  await expect(send(page)).toBeDisabled();
  await target(page).click();
  await dialog(page).getByRole("button", { name: "Ota-onalar", exact: true }).click();
  await dialog(page).getByRole("button", { name: "Du-Chor-Ju 9:00" }).click();
  await expect(dialog(page).getByText("12 kishiga")).toBeVisible();
  await dialog(page).getByRole("button", { name: "Tayyor" }).click();
  await expect(target(page)).toHaveText(/Du-Chor-Ju 9:00 · Ota-onalar.*12 kishi/);
  await writer(page).fill("Ertaga majlis bor");
  await send(page).click();
  await expect(dialog(page).getByText("12 kishiga yuborilsinmi?")).toBeVisible();
  expect(sent, "tasdiqdan oldin hech narsa ketmaydi").toEqual([]);
  await dialog(page).getByRole("button", { name: "12 kishiga yuborish" }).click();
  await expect(dialog(page)).toHaveCount(0);
  expect(sent.map((s) => s.to)).toEqual(["POST", "POST new/send"]);
  expect((sent[0]?.body as AnnounceInput).audience).toMatchObject({ roles: ["PARENT"], groupIds: ["g1"], tags: [] });
  expect(sent[1]?.body).toEqual({ scheduledAt: null });
  await expect(page.getByTestId("post").last()).toContainText("Ertaga majlis bor");
  await expect(writer(page)).toHaveValue("");
  await page.reload();
  await expect(target(page)).toHaveText(/Du-Chor-Ju 9:00 · Ota-onalar.*12 kishi/);
  await page.context().close();
});

test("Tinch soat: ertalab 08:00 taklif qilinadi, hozir ham yuborsa boʻladi", async ({ browser }) => {
  const { page, sent } = await open(browser, PHONE, "/elonlar", { time: "22:10" });
  await writer(page).fill("Ertaga sinov");
  await send(page).click();
  await expect(dialog(page).getByRole("button", { name: "Hozir yuborish" })).toBeEnabled();
  await settle(page);
  await page.screenshot({ path: `${DIR}/tinch-soat.png` });
  await dialog(page).getByRole("button", { name: "Ertalab 08:00 da yuborish" }).click();
  await expect.poll(() => sent.at(-1)?.body).toEqual({ scheduledAt: at("08:00", 1) });
  await expect(page.getByText("Rejalashtirilgan", { exact: true })).toBeVisible();
  await expect(page.getByTestId("post").last()).toContainText("Ertaga 08:00 da ketadi");
  await page.context().close();
});

test("Eʼlonga qoʻshish: rasm, tugma, ovozsiz, sinov, odam va qoralama", async ({ browser }) => {
  const { page, sent } = await open(browser, PHONE, "/elonlar");
  await writer(page).fill("Yangi test joylandi");
  const chooser = page.waitForEvent("filechooser");
  await extras(page).click();
  await dialog(page).getByRole("button", { name: /^Rasm/ }).click();
  await (await chooser).setFiles({ name: "a.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgo=", "base64") });
  await expect(page.getByRole("button", { name: "Rasmni olib tashlash" })).toBeVisible();
  await extras(page).click();
  await dialog(page)
    .getByRole("button", { name: /^Xabar ostida tugma/ })
    .click();
  await dialog(page).getByLabel("Tugma yozuvi").fill("Testni ochish");
  await dialog(page).getByLabel("Bosilganda nima ochiladi").selectOption("app:/tests");
  await dialog(page).getByRole("button", { name: "Qoʻshish" }).click();
  await extras(page).click();
  await dialog(page)
    .getByRole("button", { name: /^Ovozsiz yuborish/ })
    .click();
  await target(page).click();
  await dialog(page)
    .getByRole("button", { name: /^Odamni nomi bilan/ })
    .click();
  await dialog(page).getByPlaceholder("Ism, @username yoki telefon").fill("sardor");
  await expect(dialog(page).getByRole("button", { name: /Sardor Aliyev/ })).toBeDisabled();
  await dialog(page)
    .getByRole("button", { name: /Sardor Rahimov/ })
    .click();
  await expect(dialog(page).getByText("348 kishiga")).toBeVisible();
  await settle(page);
  await page.screenshot({ path: `${DIR}/odam.png` });
  await dialog(page).getByRole("button", { name: "Tayyor" }).click();
  await settle(page);
  await page.screenshot({ path: `${DIR}/qoshimchalar.png` });
  await saveAndReopen(page, sent);
  await page.context().close();
});

/** Sinov faqat oʻziga ketadi; qoralama hamma qoʻshimchasi bilan saqlanadi va qayta ochiladi */
async function saveAndReopen(page: Page, sent: Sent[]) {
  await extras(page).click();
  await dialog(page)
    .getByRole("button", { name: /^Oʻzimga sinov/ })
    .click();
  await expect.poll(() => sent.at(-1)?.to).toBe("POST test");
  await extras(page).click();
  await dialog(page)
    .getByRole("button", { name: /^Qoralamaga saqlash/ })
    .click();
  await expect.poll(() => sent.at(-1)?.to).toBe("POST");
  expect(sent.at(-1)?.body).toMatchObject({
    text: "Yangi test joylandi",
    photoFileId: "f1",
    buttonText: "Testni ochish",
    buttonUrl: "app:/tests",
    silent: true,
    audience: { userIds: ["u9"] },
  });
  await expect(writer(page)).toHaveValue("");
  await page.getByRole("button", { name: "Qoralamalar: 1" }).click();
  await dialog(page)
    .getByRole("button", { name: /Yangi test joylandi/ })
    .click();
  await expect(writer(page)).toHaveValue("Yangi test joylandi");
  await expect(page.getByRole("button", { name: "Tahrirlashni yopish" })).toBeVisible();
  await extras(page).click();
  await dialog(page)
    .getByRole("button", { name: /^Qoralamani oʻchirish/ })
    .click();
  await dialog(page).getByRole("button", { name: "Oʻchirish", exact: true }).click();
  await expect.poll(() => sent.at(-1)?.to).toBe("DELETE new");
  await expect(writer(page)).toHaveValue("");
}

test("Hisobot: kimga yetmadi, qaytarib olish va nusxa; vaqt belgilash", async ({ browser }) => {
  const plan = post({ id: "plan", text: "Yakshanba majlis", status: "SCHEDULED", scheduledAt: at("18:00", 1) });
  const sentPost = post({ id: "p2", text: "Sinov testi", sentAt: at("08:20"), stats: { total: 3, pending: 0, sent: 1, failed: 1, blocked: 1, deleted: 0 } });
  const { page, sent } = await open(browser, PHONE, "/elonlar", { posts: [plan, sentPost] });
  await page.getByTestId("post").first().click();
  await expect(dialog(page).getByText(/botni bloklagan/)).toBeVisible();
  await settle(page);
  await page.screenshot({ path: `${DIR}/hisobot.png` });
  await dialog(page)
    .getByRole("button", { name: /^Qaytarib olish/ })
    .click();
  expect(sent).toEqual([]);
  await dialog(page).getByRole("button", { name: "Qaytarib olish" }).click();
  await expect.poll(() => sent.at(-1)?.to).toBe("POST p2/recall");
  await dialog(page)
    .getByRole("button", { name: /^Nusxa olish/ })
    .click();
  await expect(writer(page)).toHaveValue("Sinov testi");
  await expect(dialog(page)).toHaveCount(0);
  // Boshqa sahifaga oʻtib qaytsa, tahrirlanayotgani ham, uning «Kimga»si ham joyida
  await goTo(page, "/yana");
  await goTo(page, "/elonlar");
  await expect(writer(page)).toHaveValue("Sinov testi");
  await expect(page.getByRole("button", { name: "Tahrirlashni yopish" })).toBeVisible();
  await extras(page).click();
  await dialog(page)
    .getByRole("button", { name: /^Vaqtini belgilash/ })
    .click();
  await dialog(page)
    .getByLabel("Qachon yuborilsin")
    .fill(`${at("12:00", 2).slice(0, 10)}T12:00`);
  await dialog(page)
    .getByRole("button", { name: /12:00 da yuborish/ })
    .click();
  await expect.poll(() => sent.at(-1)?.body).toEqual({ scheduledAt: at("12:00", 2) });
  await page.getByTestId("post").filter({ hasText: "Yakshanba majlis" }).click();
  await dialog(page)
    .getByRole("button", { name: /^Yuborishni bekor/ })
    .click();
  await expect.poll(() => sent.at(-1)?.to).toBe("POST plan/cancel");
  await expect(page.getByRole("button", { name: "Qoralamalar: 1" })).toBeVisible();
  await page.context().close();
});
