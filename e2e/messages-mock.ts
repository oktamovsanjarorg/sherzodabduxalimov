import type {
  AdminUserRow,
  AnnounceAudience,
  AnnounceDetail,
  AnnounceInput,
  AnnouncePreview,
  AnnounceRow,
  ChatMessageView,
  ChatThreadRow,
} from "@onatili/shared";
import type { Page } from "@playwright/test";

// «Xabarlar» va «Eʼlonlar» testlari: hamma javob shu yerda beriladi. Eʼlon soʻrovlari serverga umuman yetmaydi,
// shuning uchun testda hech kimga xabar ketmaydi. Ismlar oʻylab topilgan.

/** Toshkent vaqti bilan bugungi (yoki `shift` kun nari) soat */
export function at(time: string, shift = 0): string {
  const day = new Date(Date.now() + 5 * 3600_000 + shift * 864e5).toISOString().slice(0, 10);
  return new Date(`${day}T${time}:00+05:00`).toISOString();
}

export const GROUPS = ["Du-Chor-Ju 9:00", "Du-Chor-Ju 14:00", "Se-Pay-Shan"].map((name, i) => ({
  id: `g${i + 1}`,
  name,
  schedule: name,
  isActive: true,
  studentCount: 12,
}));

const EVERYONE: AnnounceAudience = { roles: ["STUDENT", "PARENT"], groupIds: [], modes: [], tags: [], onlyAccepted: true, userIds: [] };
const NO_STATS = { total: 0, pending: 0, sent: 0, failed: 0, blocked: 0, deleted: 0 };

export function post(p: Partial<AnnounceRow> & Pick<AnnounceRow, "id" | "text">): AnnounceRow {
  const base = {
    title: null,
    hasPhoto: false,
    photoFileId: null,
    silent: false,
    buttonText: null,
    status: "SENT",
    audience: EVERYONE,
    recalledAt: null,
  } as const;
  return {
    ...base,
    audienceLabel: "Oʻquvchilar, Ota-onalar",
    scheduledAt: null,
    sentAt: null,
    createdAt: at("09:00", -6),
    author: "Ustoz",
    stats: NO_STATS,
    ...p,
  };
}
const POSTS: AnnounceRow[] = [
  post({ id: "p1", text: "Ertaga dars soat 15:00 da boshlanadi. Kech qolmang.", sentAt: at("18:05", -5), stats: { ...NO_STATS, total: 347, sent: 347 } }),
  post({
    id: "p2",
    text: "**Yakshanba kuni sinov testi boʻladi.** 1–5-mavzularni takrorlab keling.",
    sentAt: at("08:20"),
    stats: { ...NO_STATS, total: 347, sent: 345, blocked: 1, failed: 1 },
  }),
];

const detail = (a: AnnounceRow): AnnounceDetail => ({
  ...a,
  buttonUrl: a.buttonText ? "app:/tests" : null,
  canRecall: a.status === "SENT" && !a.recalledAt,
  recipients:
    a.status === "SENT"
      ? [
          {
            id: "r1",
            userId: "u1",
            name: "Aziza Karimova",
            username: "aziza_test",
            role: "STUDENT",
            status: "SENT",
            error: null,
            sentAt: a.sentAt,
            deleted: false,
          },
          { id: "r2", userId: "u2", name: "Farzona Qodirova", username: null, role: "PARENT", status: "BLOCKED", error: null, sentAt: null, deleted: false },
          {
            id: "r3",
            userId: "u3",
            name: "Bekzod Aliyev",
            username: null,
            role: "STUDENT",
            status: "FAILED",
            error: "Telegram javob bermadi",
            sentAt: null,
            deleted: false,
          },
        ]
      : [],
});

const thread = (userId: string, name: string, note: string, lastText: string, lastAt: string, p: Partial<ChatThreadRow> = {}): ChatThreadRow => ({
  userId,
  name,
  note,
  about: note,
  role: "STUDENT",
  lastText,
  lastAt,
  lastDirection: "IN",
  waiting: 0,
  problem: false,
  ...p,
});
const THREADS: ChatThreadRow[] = [
  thread("u1", "Aziza Karimova", "Du-Chor-Ju 9:00", "Ustoz, bugun darsga kech qolaman", at("08:12"), { waiting: 2 }),
  thread("u2", "Dilshod Rahimov", "Du-Chor-Ju 9:00", "Yaxshi, ertaga olib keling", at("07:47"), { lastDirection: "OUT" }),
  thread("u3", "Nodira opa", "Azizaning onasi", "Toʻlovni ertaga qilaman", at("07:30"), { waiting: 1, role: "PARENT" }),
  thread("u4", "Farzona", "Yangi kirgan", "Botga kirdi, ismini yozmagan", at("07:05"), { problem: true }),
  thread(
    "u5",
    "Abdulazizxoʻja Muhammadrahimov-Toshpoʻlatov",
    "Du-Chor-Ju 14:00 kechki guruh",
    "Juda uzun xabar matni bitta qatorga sigʻmaydi va qisqaradi",
    at("20:40", -1),
    {
      waiting: 12,
      problem: true,
    },
  ),
  thread("u6", "Malika Yusupova", "Se-Pay-Shan", "📷 Rasm", at("12:00", -3)),
];
const say = (i: number, p: Partial<ChatMessageView>): ChatMessageView => ({
  id: `m${i}`,
  direction: "IN",
  text: `Savol ${i}: bu mavzuni tushunmadim`,
  mediaKind: null,
  authorName: null,
  via: "bot",
  problem: false,
  createdAt: at(`07:${String(10 + i)}`, i < 12 ? -1 : 0),
  ...p,
});
const MESSAGES = [
  ...Array.from({ length: 24 }, (_, i) =>
    say(i, i % 3 === 1 ? { direction: "OUT", authorName: "Ustoz", via: "admin", text: "Yaxshi, darsda tushuntiraman" } : {}),
  ),
  say(24, { direction: "OUT", via: "system", text: "Bugun dars bor", problem: true }),
  say(25, { text: "Ustoz, bugun darsga kech qolaman" }),
];

const PEOPLE = [
  { userId: "u9", name: "Sardor Rahimov", telegramLinked: true },
  { userId: "u10", name: "Sardor Aliyev", telegramLinked: false },
].map(
  (p) =>
    ({
      ...p,
      studentId: p.userId,
      username: null,
      phone: null,
      role: "STUDENT",
      group: GROUPS[0],
      state: "GROUP",
      children: [],
      childIds: [],
      full: true,
    }) as unknown as AdminUserRow,
);

/** Nechta kishiga borishi: tanlovga qarab, serverdagidek */
function preview(a: AnnounceAudience): AnnouncePreview {
  const few = a.tags.length > 0;
  const reachable = (a.roles.length ? (few ? 6 : a.groupIds.length ? 12 : 347) : 0) + a.userIds.length;
  const names = Array.from({ length: Math.min(reachable, 300) }, (_, i) => `Oʻquvchi ${i + 1}`);
  const missing = few ? ["Jasur Karimov", "Malika Yusupova"] : [];
  return { reachable, noTelegram: missing.length, byRole: {}, sample: names.slice(0, 5), names, missing };
}

export interface Sent {
  to: string;
  body: unknown;
}

/** Roʻyxat, bitta suhbat, guruhlar va odam qidiruvi */
async function mockChats(page: Page, lists: string[]) {
  await page.route("**/api/admin/groups", (r) => r.fulfill({ json: GROUPS }));
  await page.route("**/api/admin/users?**", (r) => r.fulfill({ json: PEOPLE }));
  await page.route("**/api/admin/chat?**", (r) => {
    lists.push(new URL(r.request().url()).search);
    return r.fulfill({ json: THREADS });
  });
  await page.route("**/api/admin/chat/u*", (r) =>
    r.fulfill({
      json: {
        user: {
          id: "u1",
          name: "Aziza Karimova",
          role: "STUDENT",
          phone: "+998000000000",
          reachable: true,
          students: [{ studentId: "s1", name: "Aziza Karimova", groupName: "Du-Chor-Ju 9:00" }],
        },
        messages: MESSAGES,
      },
    }),
  );
}

/** Hamma soʻrovlarga javob; qaytargan roʻyxatda paneldan ketgan yozish soʻrovlari yigʻiladi */
export async function mockMessages(page: Page, posts: AnnounceRow[] = POSTS): Promise<{ sent: Sent[]; lists: string[] }> {
  let rows = [...posts];
  const sent: Sent[] = [];
  const lists: string[] = [];
  const find = (id: string) => rows.find((r) => r.id === id) ?? post({ id, text: "?" });
  const put = (a: AnnounceRow) => {
    rows = [...rows.filter((r) => r.id !== a.id), a];
    return detail(a);
  };
  await mockChats(page, lists);
  await page.route("**/api/admin/announcements**", (r) => r.fulfill({ json: rows }));
  await page.route("**/api/admin/announcements/**", (r) => {
    const req = r.request();
    const [id = "", act = ""] = new URL(req.url()).pathname.split("/announcements/")[1]?.split("/") ?? [];
    if (id === "photo" && req.method() === "GET") return r.fulfill({ contentType: "image/svg+xml", body: PHOTO });
    if (req.method() === "GET") return r.fulfill({ json: detail(find(id)) });
    const body: unknown = id === "photo" || req.method() === "DELETE" ? null : req.postDataJSON();
    if (id === "preview") return r.fulfill({ json: preview((body as { audience: AnnounceAudience }).audience) });
    sent.push({ to: `${req.method()} ${id}${act && `/${act}`}`, body });
    if (id === "photo") return r.fulfill({ json: { fileId: "f1" } });
    if (id === "test" || req.method() === "DELETE") {
      rows = rows.filter((x) => x.id !== id);
      return r.fulfill({ json: { ok: true } });
    }
    if (act === "send") {
      const when = (body as { scheduledAt: string | null }).scheduledAt;
      const now = { status: "SENT", sentAt: at("14:31"), stats: { ...NO_STATS, total: 347, sent: 347 } } as const;
      return r.fulfill({ json: put({ ...find(id), ...(when ? { status: "SCHEDULED", scheduledAt: when } : now) }) });
    }
    if (act === "recall") {
      put({ ...find(id), recalledAt: at("14:31") });
      return r.fulfill({ json: { queued: 345 } });
    }
    if (act === "duplicate") return r.fulfill({ json: put({ ...find(id), id: "copy", status: "DRAFT", sentAt: null, stats: NO_STATS }) });
    if (act === "cancel") return r.fulfill({ json: put({ ...find(id), status: "DRAFT", scheduledAt: null }) });
    return r.fulfill({ json: put({ ...find(id), ...input(body) }) });
  });
  await page.route("**/api/admin/announcements", (r) => {
    if (r.request().method() === "GET") return r.fulfill({ json: rows });
    const body: unknown = r.request().postDataJSON();
    sent.push({ to: "POST", body });
    return r.fulfill({ json: put(post({ id: "new", text: "", status: "DRAFT", createdAt: at("14:30"), ...input(body) })) });
  });
  return { sent, lists };
}
const input = (body: unknown): Partial<AnnounceRow> => {
  const { text, photoFileId, buttonText, silent, audience } = body as AnnounceInput;
  return { text, photoFileId: photoFileId ?? null, hasPhoto: !!photoFileId, buttonText: buttonText ?? null, silent, audience };
};
const PHOTO = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect width="600" height="400" fill="#7bc862"/></svg>`;
