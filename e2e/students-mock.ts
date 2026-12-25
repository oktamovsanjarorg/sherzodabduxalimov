import { signInitData } from "@onatili/shared/server";
import type {
  AdminGroup,
  AdminParentLink,
  AdminUserRow,
  DuplicateRow,
  InboxView,
  NewcomerRow,
  NewcomersResult,
  RosterRow,
  StudentViewCounts,
} from "@onatili/shared";
import type { Browser, Page } from "@playwright/test";
import { E2E_OWNER } from "../playwright.config";
import { newTgId } from "./telegram";

// «O'quvchilar» va «Ko'rib chiqish» (panel-7, 7a, 8, 8a) uchun o'ylab topilgan ro'yxat. Kirish haqiqiy API bilan

const API = "http://127.0.0.1:4100/api";
export const ADMIN = "http://127.0.0.1:5181/admin";
/** Kirish cheklovi IP boʻyicha: har yurishda boshqa manzil, qayta yurgizilgan test 429 olmasin */
const IP = { "x-real-ip": `10.11.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` };

const G = [
  { id: "g1", name: "Du-Chor-Ju 9:00" },
  { id: "g2", name: "Du-Chor-Ju 14:00" },
  { id: "g3", name: "Se-Pay-Shan 16:00" },
];
export const GROUPS = G.map((g, i) => ({ ...g, isActive: true, studentCount: [3, 4, 2][i] })) as unknown as AdminGroup[];

const row = (n: number, name: string, group: number | null, over: Partial<RosterRow> = {}): RosterRow => ({
  studentId: `s${n}`,
  userId: `u${n}`,
  name,
  username: null,
  phone: `+9989000010${String(n).padStart(2, "0")}`,
  group: group === null ? null : (G[group] ?? null),
  state: group === null ? "NO_GROUP" : "GROUP",
  telegramLinked: true,
  parents: { approved: 1, pending: 0, contacts: 0 },
  subscriptionEndsAt: null,
  payState: group === null ? null : "PAID",
  attendance30: { present: 8, absent: 0, total: 8 },
  lastActiveAt: null,
  startedOn: "2026-09-01",
  accessMode: "AUTO",
  hasAccess: true,
  blocked: false,
  ...over,
});
const NO_PARENT = { parents: { approved: 0, pending: 0, contacts: 0 } };
// Ataylab alifbo tartibida emas: sahifa o'zi saralaydi
export const ROSTER: RosterRow[] = [
  row(9, "Diyor Qodirov", 0),
  row(15, "Akmal Joʻrayev", 0, { payState: "DEBTOR" }),
  row(23, "Anvar Eshonqulov", 2, { payState: "DEBTOR", ...NO_PARENT }),
  row(5, "Bekzod Tursunov", null),
  row(0, "Dilnoza Allayarova", 1),
  row(13, "Farruh Xolmatov", 1, NO_PARENT),
  row(18, "Feruza Olimova", 0, NO_PARENT),
  row(12, "Gulnora Ismoilova", 1, { telegramLinked: false }),
  row(11, "Islom Berdiyev", 2, { payState: "DEBTOR" }),
  row(31, "Kamola Yoʻldosheva", null, { state: "ONLINE", subscriptionEndsAt: "2099-01-20T00:00:00.000Z" }),
  row(32, "Lola Sattorova", null, { state: "ONLINE", subscriptionEndsAt: "2026-11-20T00:00:00.000Z" }),
  row(33, "Abdurahmonova Shaxrizoda Ergashevna", 1, { payState: "DEBTOR" }),
];
export const PARENTS = [
  { userId: "p1", name: "Nodira Joʻrayeva", children: ["Akmal Joʻrayev"], childIds: ["s15"], phone: "+998900002001" },
  { userId: "p2", name: "Botir Allayarov", children: ["Dilnoza Allayarova"], childIds: ["s0"], phone: "+998900002002" },
].map((p): AdminUserRow => ({
  ...p,
  studentId: null,
  username: null,
  role: "PARENT",
  telegramLinked: true,
  group: null,
  state: null,
  full: false,
  waiting: [],
  paid: null,
  blocked: false,
  firstSeenAt: "2026-12-01T05:00:00.000Z",
}));

const inView = (r: RosterRow, view: string) =>
  view === "" || view === "all"
    ? true
    : view === "bot"
      ? r.telegramLinked
      : view === "online"
        ? r.state === "ONLINE"
        : view === "none"
          ? r.state === "NO_GROUP"
          : r.group?.id === view;
const size = (view: string) => ROSTER.filter((r) => inView(r, view)).length;
export const VIEWS: StudentViewCounts = {
  all: size("all"),
  groups: G.map((g) => ({ ...g, isActive: true, count: size(g.id) })),
  online: size("online"),
  none: size("none"),
  parents: PARENTS.length,
  bot: size("bot") + PARENTS.length,
};

const newcomer = (n: number, name: string, over: Partial<NewcomerRow> = {}): NewcomerRow => {
  const at = new Date(Date.now() - n * 60_000).toISOString();
  return {
    studentId: `n${n}`,
    userId: `nu${n}`,
    name,
    username: null,
    phone: null,
    photoUrl: null,
    createdAt: at,
    lastSeenAt: at,
    archivedAt: null,
    duplicateOf: [],
    parentStatus: "NONE",
    invitedGroup: null,
    activity: { lessons: 0, tests: 0, essays: 0 },
    nameConfirmed: true,
    matches: [],
    ...over,
  };
};
const target = { hasAttendance: true, hasPayments: true };
export const NEWCOMERS: Record<InboxView, NewcomerRow[]> = {
  active: [
    newcomer(1, "Muslima Raxmonova", {
      matches: [{ studentId: "s50", name: "Muslima Raxmonova", groupName: "Du-Chor-Ju 14:00", reasons: ["NAME"], ...target }],
    }),
    newcomer(2, "Aziza Toshmatova", { invitedGroup: { id: "g2", name: "Du-Chor-Ju 14:00" } }),
    newcomer(3, "Doston Yusupov", { activity: { lessons: 0, tests: 2, essays: 1 }, phone: "+998900003003", username: "doston_y" }),
    newcomer(4, "Sardor Aliyev", {
      duplicateOf: [
        { studentId: "s60", name: "Sardor Aliyev", groupName: "Du-Chor-Ju 9:00", reasons: ["PHONE", "NAME"], ...target },
        { studentId: "s61", name: "Sardorbek Aliyev", groupName: null, reasons: ["SIMILAR_NAME"], hasAttendance: false, hasPayments: false },
      ],
    }),
    newcomer(5, "tg_nick", { nameConfirmed: false, parentStatus: "PENDING" }),
  ],
  old: [newcomer(60 * 24 * 40, "Jasur Toshmatov")],
  archive: [newcomer(60 * 24 * 120, "Malika Nazarova", { archivedAt: "2026-12-01T00:00:00.000Z" })],
};
const DUPLICATES: DuplicateRow[] = [
  {
    student: { id: "s70", name: "Farzona Hazratova", username: "farzona", phone: "+998900007000", groupName: null, parentStatus: "NONE" },
    placeholder: { id: "s71", name: "Farzona Hazratova", groupName: "Du-Chor-Ju 9:00", attendance: 12 },
  },
];
const REQUESTS = [1, 2].map(
  (n): AdminParentLink =>
    ({
      id: `l${n}`,
      status: "PENDING",
      relation: "Onasi",
      phone: `+99890000400${n}`,
      flags: [],
      createdAt: new Date().toISOString(),
      reviewedBy: null,
      rejectReason: null,
      student: { name: ROSTER[n]?.name, username: null, phone: ROSTER[n]?.phone, groupName: ROSTER[n]?.group?.name ?? null },
      parent: { name: `Ota-ona ${n}`, username: null },
    }) as unknown as AdminParentLink,
);

export interface Sent {
  method: string;
  path: string;
  body: unknown;
}
export interface Options {
  newcomers?: Record<InboxView, NewcomerRow[]>;
  requests?: AdminParentLink[];
  duplicates?: DuplicateRow[];
}

/** Taklif havolalari: o'quvchi qo'shilganda va guruh oynasida. n: nechanchi havola (almashtirilsa oshadi) */
export const STUDENT_LINK = "https://t.me/onatili_bot?start=s_Ab3-_x9Z";
export const groupLink = (n: number) => `https://t.me/onatili_bot?start=g_0aZ-_9bY1cX2dW3eV4fU5${n}`;

/** Panelga kiradi va ro'yxat javoblarini beradi. Qaytadi: yuborilgan yozish so'rovlari */
export async function mockStudents(page: Page, opts: Options = {}): Promise<Sent[]> {
  const user = JSON.stringify({ id: newTgId(), first_name: "Ustoz", username: E2E_OWNER });
  const initData = signInitData({ auth_date: String(Math.floor(Date.now() / 1000)), user }, process.env.BOT_TOKEN ?? "");
  const res = await fetch(`${API}/auth/telegram`, {
    method: "POST",
    headers: { "content-type": "application/json", ...IP },
    body: JSON.stringify({ initData, admin: true }),
  });
  if (!res.ok) throw new Error(`login: HTTP ${res.status}`);
  const session = JSON.stringify({ ...((await res.json()) as object), expiresAt: Date.now() + 864e5 });
  await page.addInitScript(`sessionStorage.setItem("onatili-admin-session", ${JSON.stringify(session)});`);
  await page.route(/telegram\.org/, (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: "" }));

  const news = opts.newcomers ?? NEWCOMERS;
  const counts = { active: news.active.length, old: news.old.length, archive: news.archive.length };
  const newcomers = (view: InboxView): NewcomersResult => ({ total: counts.active, counts, rows: news[view] });
  const sent: Sent[] = [];
  const match = (q: string, ...fields: (string | null)[]) => !q || fields.some((f) => f?.toLowerCase().includes(q.toLowerCase()));
  const answers: Record<string, (p: URLSearchParams) => unknown> = {
    "/admin/groups": () => GROUPS,
    "/admin/students/views": () => VIEWS,
    "/admin/students/new": (p) => newcomers((p.get("view") as InboxView | null) ?? "active"),
    "/admin/students/duplicates": () => opts.duplicates ?? DUPLICATES,
    "/admin/parent-links": () => opts.requests ?? REQUESTS,
    "/admin/roster": (p) => ROSTER.filter((r) => inView(r, p.get("groupId") ?? "") && match(p.get("q") ?? "", r.name, r.phone)),
    "/admin/users": (p) => PARENTS.filter((u) => match(p.get("q") ?? "", u.name, u.phone, ...u.children)),
  };
  let link: string | null = null;
  let made = 0;
  await page.route(/\/api\/admin\/(groups|students|parent-links|roster|users)(\/|\?|$)/, async (r) => {
    const url = new URL(r.request().url());
    const path = url.pathname.replace(/^.*\/api/, "");
    if (/^\/admin\/groups\/\w+\/invite$/.test(path)) {
      const method = r.request().method();
      if (method !== "GET") sent.push({ method, path, body: null });
      if (method === "POST") link = groupLink(++made);
      if (method === "DELETE") link = null;
      return r.fulfill({ json: { inviteUrl: link } });
    }
    if (r.request().method() !== "GET") {
      sent.push({ method: r.request().method(), path, body: r.request().postDataJSON() });
      return r.fulfill({ json: { ok: true, name: "Muslima Raxmonova", done: 2, skipped: 0, studentId: "s99", inviteUrl: STUDENT_LINK } });
    }
    const answer = answers[path];
    return answer ? r.fulfill({ json: answer(url.searchParams) }) : r.fallback();
  });
  return sent;
}

export async function studentsPage(browser: Browser, width: number, opts: Options = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: width >= 1024 ? 900 : 844 }, deviceScaleFactor: 1, extraHTTPHeaders: IP });
  const page = await ctx.newPage();
  const sent = await mockStudents(page, opts);
  return { ctx, page, sent };
}

/** Sahifa yonga surilmaydi */
export const sideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
