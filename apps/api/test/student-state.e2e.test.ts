import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import type { RosterRow, StudentState, StudentViewCounts, TeacherStats } from "@onatili/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { resolveAudience } from "../src/announce/audience";
import { stateWhere } from "../src/students/student-state";
import { OWNER, createApp, login, parentTgId } from "./helpers";

const prisma = new PrismaClient();
const TAG = "E2E-holat";
const PLAN = "e2e-holat-plan";
const DAY = 86_400_000;
const TG = {
  owner: 900004001,
  group: 900004002,
  online: 900004003,
  ended: 900004004,
  none: 900004005,
  removed: 900004006,
  fresh: 900004007,
  refunded: 900004008,
  finished: 900004009,
};
type Who = Exclude<keyof typeof TG, "owner">;
/** Kutilgan holat: qo'lda kiritilgan (typed) o'quvchi ham guruhsiz */
const EXPECTED: Record<Who | "typed", StudentState> = {
  group: "GROUP",
  online: "ONLINE",
  ended: "ONLINE",
  none: "NO_GROUP",
  removed: "NO_GROUP",
  refunded: "NO_GROUP",
  typed: "NO_GROUP",
  fresh: "NEW",
  finished: "FINISHED",
};

async function cleanup() {
  const tg = Object.values(TG).flatMap((t) => [BigInt(t), parentTgId(t)]);
  await prisma.user.deleteMany({ where: { OR: [{ telegramId: { in: tg } }, { firstName: { startsWith: TAG } }] } });
  await prisma.group.deleteMany({ where: { name: { startsWith: TAG } } });
  await prisma.plan.deleteMany({ where: { id: PLAN } });
}

describe("Online va Guruhsiz: holat guruh va obunadan hisoblanadi (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  let groupId = "";
  const users: Record<string, string> = {};
  const ids: Record<string, string> = {};
  const req = (method: "GET" | "POST" | "DELETE", url: string, payload?: object, headers = H) => app.inject({ method, url: `/api${url}`, headers, payload });
  const counts = async () => (await req("GET", "/admin/students/views")).json() as StudentViewCounts;
  const roster = async (view: string) => (await req("GET", `/admin/roster?groupId=${view}`)).json() as RosterRow[];
  /** Shu test o'quvchilaridan qaysilari ro'yxatda */
  const listed = async (view: string) => {
    const rows = new Set((await roster(view)).map((r) => r.studentId));
    return Object.keys(ids)
      .filter((k) => rows.has(ids[k]!))
      .sort();
  };
  const subscribe = (who: Who, from: number, to: number, status: "ACTIVE" | "EXPIRED" | "CANCELLED") =>
    prisma.subscription.create({
      data: { userId: users[who]!, planId: PLAN, startsAt: new Date(Date.now() + from * DAY), endsAt: new Date(Date.now() + to * DAY), status },
    });

  beforeAll(async () => {
    await cleanup();
    app = await createApp();
    H = (await login(app, TG.owner, "Ega", OWNER)).headers;
    await prisma.plan.create({ data: { id: PLAN, name: "Oylik", priceUzs: 1000, durationDays: 30 } });
    groupId = (await prisma.group.create({ data: { name: `${TAG} guruh` } })).id;
    for (const who of Object.keys(TG).filter((k) => k !== "owner") as Who[]) {
      users[who] = (await login(app, TG[who], `${TAG} ${who}`, undefined, { accepted: who !== "fresh", paid: false })).userId;
      ids[who] = (await prisma.studentProfile.findUniqueOrThrow({ where: { userId: users[who] } })).id;
    }
    ids.typed = (await req("POST", "/admin/students", { firstName: `${TAG} typed` })).json().studentId;
    await req("POST", `/admin/groups/${groupId}/students`, { studentIds: [ids.group, ids.removed] });
    await req("DELETE", `/admin/groups/${groupId}/students/${ids.removed}`);
    await subscribe("group", -1, 29, "ACTIVE"); // guruhda va obunasi ham bor: guruhda
    await subscribe("online", -1, 29, "ACTIVE");
    await subscribe("ended", -60, -30, "EXPIRED");
    await subscribe("refunded", -1, 29, "CANCELLED");
    await subscribe("finished", -1, 29, "ACTIVE"); // obunasi bor, lekin o'qishni tugatgan: online emas
    await prisma.studentProfile.update({ where: { id: ids.finished }, data: { finishedAt: new Date() } });
    await subscribe("fresh", -1, 29, "ACTIVE"); // to'lagan, lekin hali ko'rib chiqilmagan
  });
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
    await app?.close();
  });

  it("har bir o'quvchi aynan bitta holatda; baza filtri va hisoblangan holat bir xil", async () => {
    const rows = new Map((await roster("")).map((r) => [r.studentId, r.state]));
    for (const [who, state] of Object.entries(EXPECTED)) {
      expect(rows.get(ids[who]!), who).toBe(state);
      const hits: string[] = [];
      for (const [s, where] of Object.entries(stateWhere)) if (await prisma.studentProfile.count({ where: { AND: [where, { id: ids[who] }] } })) hits.push(s);
      expect(hits, who).toEqual([state]);
    }
  });

  it("ro'yxatdagi tanlovlar: yangi o'quvchi faqat bot foydalanuvchilarida", async () => {
    expect(await listed("online")).toEqual(["ended", "online"]);
    expect(await listed("none")).toEqual(["none", "refunded", "removed", "typed"]);
    expect(await listed(groupId)).toEqual(["group"]);
    expect(await listed("all")).toEqual(["ended", "group", "none", "online", "refunded", "removed", "typed"]);
    expect(await listed("bot")).toEqual(["ended", "finished", "fresh", "group", "none", "online", "refunded", "removed"]);
  });

  it("sonlar ro'yxat bilan bir xil: barcha = guruhlar + online + guruhsiz", async () => {
    // Boshqa test fayllari ayni paytda o'quvchi qo'shishi mumkin: farq nolga tushguncha qayta o'qiladi
    const diff = async () => {
      const c = await counts();
      const [all, online, none, bot, group] = await Promise.all(["all", "online", "none", "bot", groupId].map(async (v) => (await roster(v)).length));
      return {
        all: c.all - (all ?? 0),
        online: c.online - (online ?? 0),
        none: c.none - (none ?? 0),
        bot: c.bot - c.parents - (bot ?? 0),
        group: (c.groups.find((g) => g.id === groupId)?.count ?? 0) - (group ?? 0),
        sum: c.all - c.groups.reduce((s, g) => s + g.count, 0) - c.online - c.none,
      };
    };
    await expect.poll(diff, { timeout: 10_000 }).toEqual({ all: 0, online: 0, none: 0, bot: 0, group: 0, sum: 0 });
    expect((await counts()).parents).toBeGreaterThanOrEqual(7);
  });

  it("obunasi tugagan o'quvchining sanasi ko'rinadi, lekin darslari yopiq", async () => {
    const row = (await roster("online")).find((r) => r.studentId === ids.ended);
    expect(new Date(row?.subscriptionEndsAt ?? 0).getTime()).toBeLessThan(Date.now());
    expect(row?.subscriptionEndsAt).not.toBeNull();
    expect(row?.hasAccess).toBe(false);
  });

  it("e'lon: online faqat obunachilar, guruhsizlar alohida, yangilar hech biriga kirmaydi", async () => {
    const mine = new Map(Object.entries(users).map(([who, id]) => [id, who]));
    const to = async (modes: ("ONLINE" | "OFFLINE" | "NO_GROUP")[], onlyAccepted = true) =>
      (await resolveAudience(prisma, { roles: ["STUDENT"], groupIds: [], modes, tags: [], onlyAccepted, userIds: [] }))
        .flatMap((t) => mine.get(t.userId) ?? [])
        .sort();
    expect(await to(["ONLINE"])).toEqual(["ended", "online"]);
    expect(await to(["ONLINE"], false)).toEqual(["ended", "online"]);
    expect(await to(["NO_GROUP"], false)).toEqual(["none", "refunded", "removed"]);
    expect(await to(["OFFLINE"])).toEqual(["group"]);
    expect(await to(["ONLINE", "NO_GROUP"])).toEqual(["ended", "none", "online", "refunded", "removed"]);
    expect(await to([], false)).toContain("fresh");
  });

  it("statistika: guruhda, online, guruhsiz va ko'rib chiqilmagan alohida, yig'indisi jami", async () => {
    const diff = async () => {
      const s = ((await req("GET", "/admin/stats")).json() as TeacherStats).students;
      const c = await counts();
      return { online: s.online - c.online, noGroup: s.noGroup - c.none, sum: s.total - s.offline - s.online - s.noGroup - s.unreviewed };
    };
    await expect.poll(diff, { timeout: 10_000 }).toEqual({ online: 0, noGroup: 0, sum: 0 });
  });

  it("ota-ona ko'rinishi: online faqat obunasi bor farzandga yoziladi", async () => {
    const child = async (who: Who) => (await req("GET", `/me/children/${ids[who]}`)).json();
    expect(await child("online")).toMatchObject({ groupName: null, online: true });
    expect(await child("finished")).toMatchObject({ groupName: null, online: false });
    expect(await child("none")).toMatchObject({ groupName: null, online: false });
    expect(await child("group")).toMatchObject({ groupName: `${TAG} guruh`, online: false });
  });

  it("ko'rib chiqishda guruhsiz qoldirish: guruhsizlarga o'tadi, obunasi bo'lsa online", async () => {
    expect((await req("POST", "/admin/students/review-bulk", { ids: [ids.fresh], action: "none" })).json()).toEqual({ done: 1, skipped: 0 });
    expect(await listed("online")).toEqual(["ended", "fresh", "online"]);
    expect(await listed("none")).not.toContain("fresh");
  });
});
