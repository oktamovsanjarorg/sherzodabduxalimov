import { expect, type Browser, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { at, mockMessages } from "./messages-mock";
import { goTo, openPanel, TODAY, type PanelSize } from "./panel";

// «Xabarlar» va «Eʼlonlar» testlariga umumiy: sahifani ochish, tugmalar va oʻlchovlar

export const DIR = "e2e/.results/messages";
mkdirSync(DIR, { recursive: true });

export async function open(browser: Browser, size: PanelSize, path: string, opts: { time?: string; posts?: Parameters<typeof mockMessages>[1] } = {}) {
  const page = await openPanel(browser, size, "/maslahat");
  const api = await mockMessages(page, opts.posts);
  // Eng tor ekranda papkalar uch xonali son bilan ham sigʻsin
  const waitingMessages = size.width === 320 ? 128 : 3;
  await page.route("**/api/admin/today", (r) => r.fulfill({ json: { ...TODAY, todo: { ...TODAY.todo, waitingMessages } } }));
  await page.clock.setFixedTime(at(opts.time ?? "14:30"));
  await goTo(page, path);
  return { page, ...api };
}
export const PHONE: PanelSize = { width: 390, height: 844 };
export const writer = (page: Page) => page.getByRole("textbox", { name: "Eʼlon yozing" });
export const send = (page: Page) => page.getByRole("button", { name: "Yuborish", exact: true });
export const dialog = (page: Page) => page.getByRole("dialog");
export const target = (page: Page) => page.getByRole("button", { name: /^Kimga:/ });
export const extras = (page: Page) => page.getByRole("button", { name: "Rasm, tugma, vaqt va boshqalar" });

/** Yonga suriladigan, ekrandan chiqqan yoki qisqarmay kesilgan joylar */
export const cut = (page: Page) =>
  page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const out: string[] = [];
    if (document.documentElement.scrollWidth > vw) out.push(`sahifa ${document.documentElement.scrollWidth - vw}px yonga suriladi`);
    for (const el of document.querySelectorAll<HTMLElement>("#root *")) {
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2 || getComputedStyle(el).visibility === "hidden") continue;
      const name = (el.getAttribute("aria-label") ?? el.textContent ?? el.tagName).slice(0, 30);
      if (r.right > vw + 0.5 || r.left < -0.5) out.push(`«${name}» ekrandan chiqqan: ${r.left}–${r.right}`);
      const s = getComputedStyle(el);
      if (/(auto|scroll)/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 1) out.push(`«${name}» yonga suriladi`);
      if (el.tagName === "BUTTON" && s.textOverflow !== "ellipsis" && el.scrollWidth > el.clientWidth + 1) out.push(`«${name}» tugmaga sigʻmagan`);
    }
    return [...new Set(out)];
  });

/** Ekranda toʻliq koʻrinadi va ustini hech narsa yopmagan */
export async function seen(page: Page, what: ReturnType<Page["getByRole"]>, label: string) {
  await expect
    .poll(
      () =>
        what.evaluate((el) => {
          const r = el.getBoundingClientRect();
          const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return r.top >= 0 && r.bottom <= window.innerHeight + 0.5 && !!top && (el.contains(top) || top.contains(el));
        }),
      { message: label },
    )
    .toBe(true);
}
