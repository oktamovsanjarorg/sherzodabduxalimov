import type { AdminToday, GradingItem, GradingPace, GradingQueue, PlatformAdvice } from "@onatili/shared";
import { signInitData } from "@onatili/shared/server";
import type { Browser, Page } from "@playwright/test";
import { E2E_OWNER } from "../playwright.config";
import { newTgId } from "./telegram";

// Ustoz paneli testlari uchun umumiy yordamchilar: haqiqiy kirish, «Bugun» va «Baholash» javoblari testda beriladi.

const API = "http://127.0.0.1:4100/api";
export const ADMIN = "http://127.0.0.1:5181/admin";

/** iPhone'dagi chetlar (Telegram qiymatlari): tepada soat qatori, pastda chiziq. Kontent va menyu shularga tegmasin */
export const SAFE = { top: 47, bottom: 34 };

export const TODAY: AdminToday = {
  date: "2026-12-25",
  todo: { overduePayments: { count: 6, maxDays: 15 }, receipts: 2, newStudents: 5, parentRequests: 2, waitingMessages: 3, grading: 17 },
  lessons: [
    { groupId: "g1", name: "Du-Chor-Ju 9:00", schedule: "Du-Chor-Ju 9:00", startMin: 540, students: 8, marked: 0, present: 0, state: "NOW" },
    { groupId: "g2", name: "Du-Chor-Ju 14:00", schedule: "Du-Chor-Ju 14:00", startMin: 840, students: 10, marked: 10, present: 6, state: "DONE" },
    { groupId: "g3", name: "Kechki guruh", schedule: "Du-Chor-Ju 18:00", startMin: 1080, students: 12, marked: 0, present: 0, state: "LATER" },
  ],
  nextLessonGroupId: "g1",
  missed: [],
  mine: { gradedToday: 0, gradedWeek: 0 },
};

export const ADVICE: PlatformAdvice = {
  generatedAt: "2026-12-25T09:00:00.000Z",
  pulse: [{ label: "Faol oʻquvchi", value: "212", hint: "7 kunda" }],
  advice: [
    {
      key: "payments:receipts",
      level: "urgent",
      area: "payments",
      title: "2 ta toʻlov cheki tasdiq kutmoqda",
      why: "Tasdiqlanmaguncha oʻquvchining obunasi ochilmaydi.",
      count: 2,
      action: { label: "Toʻlovlar", to: "/payments" },
    },
    {
      key: "payments:debtors:g1",
      level: "urgent",
      area: "payments",
      title: "Du-Chor-Ju 9:00: 2 oʻquvchi oylik toʻlovni toʻlamagan",
      why: "Akmal Joʻrayev (15 kun), Sardor Rahimov (15 kun). Qavsda: toʻlov kunidan beri oʻtgan kun.",
      count: 2,
      action: { label: "Qarzdorlar roʻyxati", to: "/payments?tab=OFFLINE&group=g1" },
    },
    {
      key: "parents:missing",
      level: "important",
      area: "parents",
      title: "20 oʻquvchida (67%) ota-ona ulanmagan",
      why: "Ota-ona ulanmasa, davomat, natija va toʻlov eslatmalari ularga bormaydi. Ota-onalar majlisida havolani tarqatish eng tez yoʻl.",
      short: { title: "Ota-onasi ulanmagan: 20 oʻquvchi", sub: "Davomat va natija ularga bormayapti" },
      count: 20,
      action: { label: "Oʻquvchilar", to: "/students" },
    },
    {
      key: "payments:no-start",
      level: "important",
      area: "payments",
      title: "1 offline oʻquvchining oʻqishni boshlagan sanasi kiritilmagan",
      why: "Kamola Hamidova. Sana boʻlmasa toʻlov davri va qarz hisoblanmaydi.",
      short: { title: "Boshlagan sanasi yoʻq: 1 oʻquvchi", sub: "Sana boʻlmasa, toʻlovi hisoblanmaydi" },
      count: 1,
      action: { label: "Oʻquvchini ochish", to: "/students" },
    },
    { key: "learning:hard", level: "idea", area: "learning", title: "Takrorlash testi qoʻshing", why: "Gʻoya.", count: 1 },
  ],
};

const SINCE = "2026-12-25T08:00:00.000Z";
const NAMES = ["Malika Yoʻldosheva", "Sardor Rahimov", "Zilola Ergasheva", "Bekzod Tursunov", "Nigora Saidova", "Otabek Norov", "Shahnoza Mirzayeva"];
const TOPICS = ["Yoshlar chet elda oʻqishi kerakmi?", "Vatan ostonadan boshlanadi", "Texnologiya inson muloqotini boyitadimi yoki kambagʻallashtiradimi?"];

export const ITEMS: GradingItem[] = [
  ...NAMES.map((name, i) => ({
    kind: "essay" as const,
    id: `sent-${i}`,
    name,
    where: TOPICS[i % TOPICS.length],
    pages: 0,
    since: SINCE,
    ai: i === 2 ? 17.5 : null,
    aiFailed: false,
    group: "SENT" as const,
  })),
  ...Array.from({ length: 10 }, (_, i) => ({
    kind: "test" as const,
    id: `test-${i}`,
    name: i ? `${NAMES[i % NAMES.length]}` : "Dilnoza Allayarova",
    where: "Milliy sinov 12",
    pages: 2,
    since: SINCE,
    ai: null,
    aiFailed: i === 3,
    group: "TEST" as const,
  })),
];

const counts = (waiting: number, noPages: number) => ({ waiting, noPages, done: 0, oldestAt: SINCE, nextId: "sent-0", ids: [] });
export const QUEUE: GradingQueue = {
  waiting: 17,
  oldestAt: SINCE,
  next: { kind: "SENT", sourceId: null, id: "sent-0" },
  sources: [
    { kind: "TEST", id: "t12", title: "Milliy sinov 12", date: SINCE, published: false, ...counts(10, 14) },
    { kind: "SENT", ...counts(7, 0) },
  ],
  totalEssays: 12,
};
const PACE: GradingPace = { gradedToday: 3, byStaff: [{ name: "Nodira Karimova", count: 3 }], avgSeconds: 245, sample: 12 };

export interface PanelSize {
  width: number;
  height: number;
}

let session = "";
/** Bitta kirish hamma sahifaga yetadi: API bitta IP'dan kirishni cheklaydi */
async function ownerSession(): Promise<string> {
  if (session) return session;
  const user = JSON.stringify({ id: newTgId(), first_name: "Ustoz", username: E2E_OWNER });
  const initData = signInitData({ auth_date: String(Math.floor(Date.now() / 1000)), user }, process.env.BOT_TOKEN ?? "");
  const res = await fetch(`${API}/auth/telegram`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-real-ip": `10.7.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` },
    body: JSON.stringify({ initData, admin: true }),
  });
  if (!res.ok) throw new Error(`Kirish: HTTP ${res.status}`);
  session = JSON.stringify({ ...(await res.json()), expiresAt: Date.now() + 864e5 });
  return session;
}

/** Ega sifatida kirilgan panel sahifasi; telefonda iPhone chetlari bilan */
export async function openPanel(browser: Browser, size: PanelSize, path = "/"): Promise<Page> {
  const ctx = await browser.newContext({
    viewport: size,
    deviceScaleFactor: size.width < 768 ? 2 : 1,
    locale: "uz-UZ",
    timezoneId: "Asia/Tashkent",
    extraHTTPHeaders: { "x-real-ip": `10.6.${size.width % 250}.${Math.floor(Math.random() * 250)}` },
  });
  const page = await ctx.newPage();
  await page.addInitScript(`sessionStorage.setItem("onatili-admin-session", ${JSON.stringify(await ownerSession())});`);
  if (size.width < 768) {
    await page.addInitScript((safe) => {
      document.addEventListener("DOMContentLoaded", () => {
        const root = document.documentElement;
        root.classList.add("in-telegram");
        root.style.setProperty("--tg-safe-area-inset-top", `${safe.top}px`);
        root.style.setProperty("--tg-safe-area-inset-bottom", `${safe.bottom}px`);
      });
    }, SAFE);
  }
  await page.route(/telegram\.org/, (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: "" }));
  await page.route("**/api/admin/today", (r) => r.fulfill({ json: TODAY }));
  await page.route("**/api/admin/advisor", (r) => r.fulfill({ json: ADVICE }));
  await page.route("**/api/admin/grading-queue", (r) => r.fulfill({ json: QUEUE }));
  await page.route("**/api/admin/grading/items", (r) => r.fulfill({ json: ITEMS }));
  await page.route("**/api/admin/grading/pace", (r) => r.fulfill({ json: PACE }));
  await page.goto(`${ADMIN}${path}`);
  return page;
}

/** Sahifa almashtirish: qayta yuklamasdan (router orqali) */
export async function goTo(page: Page, path: string) {
  await page.evaluate((u) => {
    history.pushState({}, "", u);
    dispatchEvent(new PopStateEvent("popstate"));
    window.scrollTo(0, 0);
  }, `/admin${path}`);
  await settle(page);
}

/** Sahifa toʻliq kelguncha: matn va balandlik ketma-ket 4 marta (400 ms) oʻzgarmasa. Router oʻtishida networkidle ishlamaydi */
export async function settle(page: Page) {
  let last = "";
  for (let same = 0, i = 0; same < 4 && i < 80; i++) {
    await page.waitForTimeout(100);
    const now = await page.evaluate(
      () => `${document.documentElement.scrollHeight}:${document.body.innerText.length}:${document.querySelectorAll("[aria-busy=true]").length}`,
    );
    same = now === last ? same + 1 : 0;
    last = now;
  }
}
