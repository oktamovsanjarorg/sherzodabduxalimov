import { expect, test, type Page } from "@playwright/test";
import { signInitData } from "@onatili/shared/server";
import { E2E_OWNER } from "../playwright.config";
import { newTgId } from "./telegram";

// Admin panel telefonda: hech bir tugma yoki havola ekran (yoki kartasi) chetidan kesilib qolmasligi kerak.
// html/body da overflow-x: clip bor, shuning uchun scrollWidth yetmaydi: har elementning o'ng cheti tekshiriladi.

const API = "http://127.0.0.1:4100/api";
const ADMIN = "http://127.0.0.1:5181/admin";
/**
 * API bitta IP'dan daqiqasiga 30 tadan ortiq so'rov kelsa kirishni (auth) to'xtatadi. Har test o'z "IP"si bilan
 * (nginx'dagidek X-Real-IP): sahifalar yuborgan so'rovlar boshqa testlarning kirishiga xalaqit bermasin
 */
let IP = { "x-real-ip": "10.9.8.7" };
const E2E_EXTERNAL_CODE = "E2EMOBILE_2026-12-01";

const ROUTES = [
  "/",
  "/students",
  "/oquvchilar/korib-chiqish",
  "/attendance",
  "/payments",
  "/payments?tab=SUBS",
  "/payments?tab=OFFLINE",
  "/external",
  "/essays",
  "/tests",
  "/content",
  "/questions",
  "/parents",
  "/messages",
  "/announcements",
  "/stats",
  "/billing",
  "/staff",
  "/finance",
];
const STUDENT_TABS = ["", "?tab=results", "?tab=attendance", "?tab=billing", "?tab=parents", "?tab=activity", "?tab=settings"];

function initData(id: number, firstName: string, username?: string) {
  const user = JSON.stringify({ id, first_name: firstName, ...(username ? { username } : {}) });
  return signInitData({ auth_date: String(Math.floor(Date.now() / 1000)), user }, process.env.BOT_TOKEN ?? "");
}

async function post<T>(path: string, body: unknown, token?: string): Promise<T> {
  const res = await fetch(API + path, {
    method: "POST",
    headers: { "content-type": "application/json", ...IP, ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status} ${await res.text()}`);
  return (await res.json()) as T;
}

/** Skaner (Milliy, 49 katak) eksporti: uzun ismlar, bittasi platformada yo'q — eng tor holat */
function omrCsv() {
  const head = ["Экзамен", "Имя", "Sertifikat -1-32"];
  for (let q = 1; q <= 49; q++) head.push(`Q ${q} Options`, `Q ${q} Key`, `Q ${q} Marks`);
  const line = (name: string, k: number) =>
    ["E2E", name, "0", ...Array.from({ length: 49 }, (_, q) => [q % 7 === 0 ? "" : "A", "A", q < k ? "1" : "0"]).flat()].join(",");
  return [head.join(","), line("Abdurahmonova Shaxrizoda Ergashevna", 6), line("Fayzullayeva Charos Baxtiyorovna", 5), line("Ismsiz", 30)].join("\n");
}

/** Kesilgan elementlar: o'ng cheti ekrandan yoki o'zini kesadigan ota konteynerdan chiqqan (yonga suriladigan jadval bundan mustasno) */
function clipped(page: Page) {
  return page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const out: string[] = [];
    const sel = "button, a, input, select, textarea, [role=button], [role=tab], h1, h2, h3, label";
    for (const el of document.querySelectorAll<HTMLElement>(sel)) {
      const r = el.getBoundingClientRect();
      if (r.width <= 1 || r.height <= 1 || r.right <= 0 || r.left >= vw) continue;
      let limit = vw;
      for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
        const s = getComputedStyle(a);
        if (s.textOverflow === "ellipsis") limit = Infinity;
        if (/(auto|scroll)/.test(s.overflowX)) limit = Infinity;
        if (limit === Infinity) break;
        if (/(hidden|clip)/.test(s.overflowX) && a !== document.body) limit = Math.min(limit, a.getBoundingClientRect().right);
      }
      if (r.left < limit && r.right > limit + 1) {
        const text = (el.innerText || el.getAttribute("aria-label") || el.tagName).trim().replace(/\s+/g, " ").slice(0, 40);
        out.push(`${el.tagName.toLowerCase()} «${text}» +${Math.round(r.right - limit)}px`);
      }
    }
    return [...new Set(out)];
  });
}

test.describe("admin panel telefonda", () => {
  test.describe.configure({ timeout: 240_000 });

  for (const width of [360, 412]) {
    test(`${width}px: tugmalar va matn ekranga sig'adi`, async ({ browser }) => {
      IP = { "x-real-ip": `10.9.${Math.floor(Math.random() * 250)}.${width % 250}` };
      const owner = await post<{ token: string; user: unknown }>("/auth/telegram", { initData: initData(newTgId(), "Ustoz", E2E_OWNER), admin: true });
      const st = await post<{ token: string }>("/auth/telegram", { initData: initData(newTgId(), "Ergasheva") });
      await post("/me/name", { firstName: "Ergasheva", lastName: "Shaxrizoda Abdurahmonovna" }, st.token).catch(() => {});
      const im = await post<{ id: string }>(
        "/admin/external-tests/csv/import",
        { fileName: `${E2E_EXTERNAL_CODE}.csv`, title: null, content: omrCsv() },
        owner.token,
      );
      const roster = (await (await fetch(`${API}/admin/roster`, { headers: { ...IP, authorization: `Bearer ${owner.token}` } })).json()) as {
        studentId: string;
      }[];

      const ctx = await browser.newContext({ viewport: { width, height: 860 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, extraHTTPHeaders: IP });
      await ctx.route(/telegram\.org/, (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: "" }));
      const session = JSON.stringify({ ...owner, expiresAt: Date.now() + 864e5 });
      await ctx.addInitScript(`sessionStorage.setItem("onatili-admin-session", ${JSON.stringify(session)});`);
      const page = await ctx.newPage();

      const routes = [...ROUTES, `/external/${im.id}`, ...(roster[0] ? STUDENT_TABS.map((t) => `/students/${roster[0].studentId}${t}`) : [])];
      const problems: string[] = [];
      for (const [i, route] of routes.entries()) {
        if (i === 0) await page.goto(ADMIN + route);
        else
          await page.evaluate(
            (u) => {
              history.pushState({}, "", u);
              dispatchEvent(new PopStateEvent("popstate"));
              window.scrollTo(0, 0);
            },
            `/admin${route === "/" ? "" : route}`,
          );
        await page.waitForLoadState("networkidle").catch(() => {});
        await page.waitForTimeout(400);
        const name = route.replace(/[/?=]/g, "_").replace(/_[a-z0-9]{20,}/g, "_id") || "home";
        await page.screenshot({ path: `e2e/.results/mobile/${width}${name}.png`, fullPage: true });
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        if (overflow > 0) problems.push(`${route}: sahifa ${overflow}px yonga toshadi`);
        for (const c of await clipped(page)) problems.push(`${route}: ${c}`);
      }
      await ctx.close();
      expect(problems, problems.join("\n")).toEqual([]);
    });
  }
});
