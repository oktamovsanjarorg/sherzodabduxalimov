import { expect, test } from "@playwright/test";
import { cut, dialog, DIR, extras, open, PHONE, seen, send, target, writer } from "./messages";
import { goTo, settle } from "./panel";

// Panel 11: «Xabarlar» roʻyxati, suhbat va «Eʼlonlar» kanali hamma ekranda. Eʼlon soʻrovlari brauzerda toʻxtatiladi
// (messages-mock.ts): hech kimga xabar ketmaydi.

for (const [width, height, keyboard] of [
  [320, 568, 310],
  [360, 740, 420],
  [375, 667, 370],
  [390, 844, 460],
  [393, 852, 470],
  [412, 915, 540],
  [430, 932, 560],
] as const) {
  test(`${width}: roʻyxat, suhbat, kanal va oynalar kesilmaydi, klaviatura yozish joyini yopmaydi`, async ({ browser, browserName }) => {
    test.setTimeout(90_000);
    const { page } = await open(browser, { width, height }, "/xabarlar");
    const shot = async (name: string) => {
      await settle(page);
      await page.screenshot({ path: `${DIR}/${browserName}-${width}-${name}.png` });
      expect(await cut(page), name).toEqual([]);
    };
    for (const name of ["Hammasi", /^Oʻqilmagan/, "Oʻquvchilar", "Ota-onalar"]) await seen(page, page.getByRole("tab", { name }), `${name}`);
    await shot("royxat");
    await page.getByRole("button", { name: "Filtr" }).click();
    await expect(dialog(page).getByText("Faqat muammolar")).toBeVisible();
    await shot("filtr");
    await dialog(page).getByRole("button", { name: "Tayyor" }).click();

    await page.getByRole("link", { name: /Aziza Karimova/ }).click();
    await seen(page, page.getByTestId("bubble").last(), "suhbatning oxirgi xabari");
    await shot("suhbat");
    const chat = page.getByRole("textbox", { name: "Xabar" });
    await chat.focus();
    await page.setViewportSize({ width, height: keyboard });
    await seen(page, page.getByTestId("bubble").last(), "klaviatura ochiq: oxirgi xabar");
    await seen(page, chat, "klaviatura ochiq: yozish joyi");
    await shot("suhbat-klaviatura");
    await page.setViewportSize({ width, height });
    await page.getByRole("button", { name: "Orqaga" }).click();

    await page
      .getByRole("link", { name: /Eʼlonlar/ })
      .first()
      .click();
    await seen(page, page.getByTestId("post").last(), "oxirgi eʼlon");
    await expect(page.getByText("347 kishi oladi")).toBeVisible();
    await expect(page.getByText("2 kishiga yetmadi")).toBeVisible();
    await shot("kanal");
    await writer(page).fill("Ertaga dars soat 15:00 da boshlanadi, daftar va kitobni unutmang. ".repeat(4));
    await page.setViewportSize({ width, height: keyboard });
    for (const [el, name] of [
      [writer(page), "yozish joyi"],
      [target(page), "Kimga"],
      [send(page), "yuborish"],
    ] as const)
      await seen(page, el, `klaviatura ochiq: ${name}`);
    await shot("kanal-klaviatura");
    await page.setViewportSize({ width, height });

    await target(page).click();
    await dialog(page).getByRole("button", { name: "Qarzdorlar" }).click();
    await dialog(page).getByRole("button", { name: "Kimlar?" }).click();
    await expect(dialog(page).getByText("Jasur Karimov")).toBeVisible();
    await seen(page, dialog(page).getByRole("button", { name: "Tayyor" }), "Tayyor");
    await shot("kimga");
    await dialog(page).getByRole("button", { name: "Tayyor" }).click();
    await extras(page).click();
    await shot("qoshish");
    await page.keyboard.press("Escape");
    await send(page).click();
    await expect(dialog(page).getByText("6 kishiga yuborilsinmi?")).toBeVisible();
    await shot("tasdiq");
    await page.context().close();
  });
}

for (const [width, height] of [
  [820, 1180],
  [1024, 768],
  [1440, 900],
] as const) {
  test(`${width}: keng ekranda roʻyxat chapda, ochilgani oʻngda`, async ({ browser, browserName }) => {
    const { page } = await open(browser, { width, height }, "/xabarlar");
    const wide = width >= 1024;
    if (wide) await expect(page.getByText("Suhbatni tanlang")).toBeVisible();
    await page.getByRole("link", { name: /Aziza Karimova/ }).click();
    await seen(page, page.getByTestId("bubble").last(), "oxirgi xabar");
    await page.screenshot({ path: `${DIR}/${browserName}-${width}-suhbat.png` });
    expect(await cut(page)).toEqual([]);
    await goTo(page, "/elonlar");
    await seen(page, page.getByTestId("post").last(), "oxirgi eʼlon");
    await page.screenshot({ path: `${DIR}/${browserName}-${width}-kanal.png` });
    expect(await cut(page)).toEqual([]);
    const list = await page.getByTestId("chat-list").boundingBox();
    const chat = await page.getByTestId("chat-frame").boundingBox();
    if (wide) expect(chat?.x).toBeGreaterThanOrEqual((list?.x ?? 0) + (list?.width ?? 0) - 1);
    else await expect(page.getByTestId("chat-list")).toBeHidden();
    await target(page).click();
    await settle(page);
    await page.screenshot({ path: `${DIR}/${browserName}-${width}-kimga.png` });
    await page.context().close();
  });
}

test("Roʻyxat: papka, qidiruv va filtr serverga boradi, qaytganda saqlanadi", async ({ browser }) => {
  const { page, lists } = await open(browser, PHONE, "/xabarlar");
  const last = () => new URLSearchParams(lists.at(-1));
  await page.getByRole("tab", { name: "Ota-onalar" }).click();
  await expect.poll(() => last().get("folder")).toBe("parents");
  await expect(page.getByRole("link", { name: /Eʼlonlar/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Filtr" }).click();
  await dialog(page).getByText("Faqat muammolar").click();
  await dialog(page).getByRole("button", { name: "Se-Pay-Shan" }).click();
  await dialog(page).getByRole("button", { name: "Tayyor" }).click();
  await expect.poll(() => [last().get("problems"), last().get("group")]).toEqual(["1", "g3"]);
  await page.getByRole("textbox", { name: "Qidirish" }).fill("nodira");
  await expect.poll(() => last().get("q")).toBe("nodira");
  await page.getByRole("link", { name: /Nodira opa/ }).click();
  await page.getByRole("button", { name: "Orqaga" }).click();
  await expect(page.getByRole("textbox", { name: "Qidirish" })).toHaveValue("nodira");
  await page.getByRole("button", { name: /Filtrni olib tashlash: Muammosi borlar, Se-Pay-Shan/ }).click();
  await expect.poll(() => last().get("problems")).toBeFalsy();
  await page.context().close();
});
