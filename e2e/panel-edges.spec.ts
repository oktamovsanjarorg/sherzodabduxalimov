import { PrismaClient } from "@onatili/db";
import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { goTo, openPanel, SAFE, settle } from "./panel";
import { newTgId } from "./telegram";

// Panel karkasi: chet boʻshligʻi ikki marta qoʻshilmaydi (telefonda 12–14px, eski sahifalarda koʻpi bilan 16px),
// pastki menyu hamma sahifada koʻrinadi va oxirgi qator uning tagida qolmaydi. iPhone chetlari bilan (panel.ts SAFE).

const prisma = new PrismaClient();
// Har ishchi oʻz yozuvlari bilan: parallel yurganda biri ikkinchisinikini oʻchirmasin
const TAG = `E2Eedges${Math.random().toString(36).slice(2, 8)}`;
let essayId = "";
let userId = "";
let studentId = "";

test.beforeAll(async () => {
  const group = await prisma.group.create({ data: { name: `${TAG} Du-Chor-Ju 9:00`, schedule: "Du-Chor-Ju 9:00" } });
  for (let i = 0; i < 12; i++) {
    const tgId = newTgId();
    const u = await prisma.user.create({
      data: {
        telegramId: BigInt(tgId),
        firstName: `Oʻquvchi${i}`,
        lastName: TAG,
        role: "STUDENT",
        student: { create: { groupId: group.id, mode: "OFFLINE", parentLinkCode: `${TAG}${tgId}` } },
      },
      select: { id: true, student: { select: { id: true } } },
    });
    userId = u.id;
    studentId = u.student?.id ?? "";
  }
  const essay = await prisma.essay.create({
    data: {
      userId,
      mode: "TEACHER",
      status: "SUBMITTED",
      prompt: "Kitob oʻqish odat boʻlishi kerakmi?",
      text: "Kitob insonni boyitadi. ".repeat(40),
      imageUrls: [],
    },
  });
  essayId = essay.id;
});
test.afterAll(async () => {
  await prisma.user.deleteMany({ where: { lastName: TAG } });
  await prisma.group.deleteMany({ where: { name: { startsWith: TAG } } });
  await prisma.$disconnect();
});

/** Yangi dizayndagi (packages/ui Page) sahifalar: cheti aynan 12–14px */
const NEW = () => [
  "/",
  "/davomat",
  "/baholash",
  "/baholash?tab=log",
  "/baholash?tab=stats",
  "/baholash/sinov",
  "/baholash/guruh",
  `/baholash/ish/essay/${essayId}`,
  "/baholash/ish/essay/yoq",
  "/maslahat",
  "/yana",
  "/statistika",
  "/statistika?tab=pay",
  "/ota-onalar",
];
const OLD = () => [
  "/tolovlar",
  "/oquvchilar",
  `/oquvchilar/${studentId}`,
  "/sinovlar",
  "/hisob-kitob",
  "/kontent",
  "/kontent/testlar",
  "/kontent/savollar",
  "/xodimlar",
  "/narxlar",
  "/ochirilganlar",
  "/zaxira",
  "/korish-rejimi",
];
/** Butun ekranli: oʻz cheti yoʻq */
const FULL = () => ["/xabarlar"];
/** Ochilgan suhbat va eʼlonlar kanali: Telegramʼdagidek pastki menyuni ham yopadi (yozish joyi shu yerda) */
const CHAT = () => [`/xabarlar/${userId}`, "/elonlar", "/elonlar/yangi"];

interface Edges {
  left: number;
  right: number;
  top: number;
  overflow: number;
}

/** Kontentning (matn, karta, tugma) ekran chetigacha eng yaqin joyi. Yonga suriladigan qatorlar hisobga olinmaydi */
function edges(page: Page): Promise<Edges> {
  return page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const side = document.querySelector("aside")?.getBoundingClientRect().right ?? 0;
    const main = document.querySelector("main");
    let left = Infinity;
    let right = Infinity;
    let top = Infinity;
    for (const el of main?.querySelectorAll<HTMLElement>("*") ?? []) {
      const r = el.getBoundingClientRect();
      // Ichki <main> sahifa foni, kontent emas
      if (el.tagName === "MAIN" || r.width < 2 || r.height < 2 || r.width >= vw - side - 1) continue;
      const s = getComputedStyle(el);
      const text = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim());
      const painted = s.backgroundColor !== "rgba(0, 0, 0, 0)" || s.boxShadow !== "none" || parseFloat(s.borderTopWidth) > 0;
      if (s.visibility === "hidden" || (!text && !painted)) continue;
      let skip = false;
      for (let a: HTMLElement | null = el; a && a !== main; a = a.parentElement) {
        const c = getComputedStyle(a);
        if (c.position === "fixed" || (a !== el && /(auto|scroll)/.test(c.overflowX))) skip = true;
      }
      if (skip) continue;
      left = Math.min(left, r.left - side);
      right = Math.min(right, vw - r.right);
      top = Math.min(top, r.top + window.scrollY);
    }
    return { left, right, top, overflow: document.documentElement.scrollWidth - vw };
  });
}

/** Pastki menyu: ekran tagidan xavfsiz chetcha yuqorida suzadi, ustini hech narsa yopmagan; sahifa oxirigacha surilganda oxirgi qator menyudan yuqorida */
async function tabBar(page: Page): Promise<string[]> {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(120);
  return page.evaluate((gap) => {
    const out: string[] = [];
    const nav = [...document.querySelectorAll<HTMLElement>("nav[aria-label='Asosiy menyu']")].find((n) => n.getBoundingClientRect().height > 0);
    if (!nav) return ["pastki menyu yoʻq"];
    const box = nav.parentElement?.getBoundingClientRect() ?? nav.getBoundingClientRect();
    if (Math.abs(window.innerHeight - box.bottom - gap) > 1) out.push(`menyu ostida ${window.innerHeight - box.bottom}px, kutilgani ${gap}`);
    const tabs = [...nav.querySelectorAll("button")];
    if (tabs.length !== 5) out.push(`tablar soni ${tabs.length}`);
    for (const b of tabs) {
      const r = b.getBoundingClientRect();
      for (const y of [r.top + 4, r.top + r.height / 2, r.bottom - 4])
        if (!nav.contains(document.elementFromPoint(r.left + r.width / 2, y))) out.push(`«${b.textContent}» ustini boshqa narsa yopgan`);
    }
    // Menyu ustidagi amal paneli (masalan «Saqlash»): u ham menyuni yopmasin, kontent uning tagida qolmasin
    let limit = box.top;
    for (const el of document.querySelectorAll<HTMLElement>("#root *")) {
      const s = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      if (s.position !== "fixed" || el.contains(nav) || nav.contains(el) || r.height < 2 || r.top < window.innerHeight / 2) continue;
      if (r.bottom > box.top + 1.5) out.push(`panel menyuga ${Math.round(r.bottom - box.top)}px kirgan`);
      limit = Math.min(limit, r.top);
      for (const b of el.querySelectorAll("button")) if (b.getBoundingClientRect().right > window.innerWidth) out.push(`«${b.textContent}» oʻngdan kesilgan`);
    }
    let last = 0;
    for (const el of document.querySelectorAll<HTMLElement>("main *, form *")) {
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      const text = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim());
      if (!text && !/^(BUTTON|INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) continue;
      let hidden = false;
      for (let a: HTMLElement | null = el; a && a !== document.body; a = a.parentElement) {
        const s = getComputedStyle(a);
        if (s.position === "fixed" || (a !== el && /(auto|scroll)/.test(s.overflowY))) hidden = true;
      }
      if (!hidden) last = Math.max(last, r.bottom);
    }
    if (last > limit + 0.5) out.push(`oxirgi qator ${Math.round(last - limit)}px pastda qolgan`);
    return out;
  }, SAFE.bottom);
}

const slug = (path: string) =>
  path
    .replace(/[a-z0-9]{20,}/g, "id")
    .replace(/[/?=]+/g, "-")
    .replace(/^-|-$/g, "") || "bugun";

for (const width of [320, 390, 430]) {
  test(`${width}: chet boʻshligʻi bir marta, pastki menyu hamma sahifada`, async ({ browser }) => {
    test.setTimeout(180_000);
    mkdirSync("e2e/.results/edges", { recursive: true });
    const page = await openPanel(browser, { width, height: width === 320 ? 640 : 844 });
    await settle(page);
    const problems: string[] = [];
    const table: string[] = [];
    const visit = async (path: string, min: number, max: number) => {
      await goTo(page, path);
      const e = await edges(page);
      table.push(`${path}: ${e.left} / ${e.right}, tepa ${e.top}`);
      const bad = (v: number) => Number.isFinite(v) && (v < min || v > max);
      if (bad(e.left) || bad(e.right)) problems.push(`${path}: cheti ${e.left} / ${e.right}, kutilgani ${min}–${max}`);
      if (e.overflow > 0) problems.push(`${path}: ${e.overflow}px yonga suriladi`);
      if (width === 390) await page.screenshot({ path: `e2e/.results/edges/${slug(path)}.png` });
      if (CHAT().includes(path)) {
        const box = await page.getByTestId("chat-frame").boundingBox();
        if (box?.y !== 0 || box.height !== page.viewportSize()?.height) problems.push(`${path}: suhbat butun ekranni egallamagan`);
      } else for (const p of await tabBar(page)) problems.push(`${path}: ${p}`);
      if (width === 390) await page.screenshot({ path: `e2e/.results/edges/${slug(path)}-oxiri.png` });
    };
    for (const p of NEW()) await visit(p, 12, 14);
    for (const p of OLD()) await visit(p, 12, 16);
    for (const p of [...FULL(), ...CHAT()]) await visit(p, 0, 16);
    if (process.env.EDGES) console.log(table.join("\n"));
    await page.context().close();
    expect(problems, problems.join("\n")).toEqual([]);
  });
}

test("1440: kompyuterda ham chet bir marta, yangi sahifalar bir xil chiziqda", async ({ browser }) => {
  test.setTimeout(120_000);
  const page = await openPanel(browser, { width: 1440, height: 900 });
  await settle(page);
  const problems: string[] = [];
  for (const path of [...NEW().filter((p) => !p.includes("/ish/")), ...OLD()]) {
    await goTo(page, path);
    const e = await edges(page);
    if (process.env.EDGES) console.log(`${path}: ${e.left} / ${e.right}, tepa ${e.top}`);
    // Yon menyudan keyin 1204px: kontent 1152px (max-w-6xl) oʻrtada, ichki chet 30px. Ikki marta qoʻshilsa 88 boʻlardi
    if (NEW().includes(path) && (e.left < 40 || e.left > 58)) problems.push(`${path}: chapda ${e.left}`);
    if (e.overflow > 0) problems.push(`${path}: ${e.overflow}px yonga suriladi`);
    if (await page.locator("nav[aria-label='Asosiy menyu'] button").first().isVisible()) problems.push(`${path}: kompyuterda pastki menyu chiqdi`);
  }
  await page.context().close();
  expect(problems, problems.join("\n")).toEqual([]);
});
