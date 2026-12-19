import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { tashkentToday, type GradingClaim, type GradingItem, type GradingPace, type GradingQueue } from "@onatili/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { gaps } from "../src/admin/today/grading-pace";
import { OWNER, createApp, login } from "./helpers";

const prisma = new PrismaClient();
const IDS = { owner: 900001501, helper: 900001502, student: 900001503 };
const KEY = "essay:e2e-claim-1";

describe("R-10: baholashda band qilish (F-06) va tezlik o'lchovi", () => {
  let app: NestFastifyApplication;
  let O: Record<string, string>;
  let H: Record<string, string>;
  let ownerId: string;
  const post = async <T>(url: string, payload: object, headers: Record<string, string>) =>
    (await app.inject({ method: "POST", url: `/api${url}`, headers, payload })).json() as T;

  beforeAll(async () => {
    app = await createApp();
    const owner = await login(app, IDS.owner, "Sherzod", OWNER);
    O = owner.headers;
    ownerId = owner.userId;
    const h = await login(app, IDS.helper, "Nodira");
    await prisma.user.update({ where: { id: h.userId }, data: { role: "ASSISTANT", permissions: ["ESSAYS"] } });
    H = h.headers;
  });
  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { entityId: { startsWith: "e2e-pace" } } });
    await app.close();
    await prisma.$disconnect();
  });

  it("ochgan ish boshqalarga band ko'rinadi, bo'shatilsa hammaga ochiq", async () => {
    expect(await post<GradingClaim>("/admin/grading/claim", { key: KEY }, O)).toEqual({ ok: true, by: null });
    // Boshqa xodim: band, kim ochgani ismi bilan
    const other = await post<GradingClaim>("/admin/grading/claim", { key: KEY }, H);
    expect(other.ok).toBe(false);
    expect(other.by).toBe("Sherzod");
    // O'zi qayta ochsa (yangilansa) band bo'lib qolaveradi
    expect((await post<GradingClaim>("/admin/grading/claim", { key: KEY }, O)).ok).toBe(true);
    // «Kim oldi» ustuni: boshqa xodim ko'radi, egasi o'zi ko'rmaydi
    expect(await post("/admin/grading/claims", { keys: [KEY, "essay:bosh"] }, H)).toEqual({ [KEY]: "Sherzod" });
    expect(await post("/admin/grading/claims", { keys: [KEY] }, O)).toEqual({});
    // Begona bo'shatolmaydi
    await post("/admin/grading/release", { key: KEY }, H);
    expect((await post<GradingClaim>("/admin/grading/claim", { key: KEY }, H)).ok).toBe(false);
    await post("/admin/grading/release", { key: KEY }, O);
    expect((await post<GradingClaim>("/admin/grading/claim", { key: KEY }, H)).ok).toBe(true);
    await post("/admin/grading/release", { key: KEY }, H);
  });

  it("noto'g'ri kalit rad etiladi, o'quvchi kira olmaydi", async () => {
    const bad = await app.inject({ method: "POST", url: "/api/admin/grading/claim", headers: O, payload: { key: "../x" } });
    expect(bad.statusCode).toBe(400);
    const s = await login(app, IDS.student, "Talaba");
    const res = await app.inject({ method: "POST", url: "/api/admin/grading/claim", headers: s.headers, payload: { key: KEY } });
    expect(res.statusCode).toBe(403);
  });

  it("o'lchov: bugun baholangan va bitta ishga ketgan vaqt audit jurnalidan", async () => {
    // Toshkent yarim tunidan keyingi dastlabki daqiqalarda ham hammasi "bugun"ga tushsin
    const t0 = Math.max(Date.now() - 10 * 60_000, new Date(`${tashkentToday()}T00:00:00+05:00`).getTime() + 1000);
    // 6 ta baho: 60 soniyadan; oxirgisidan oldingi tanaffus (30 daqiqa) hisobga olinmaydi
    const times = [0, 60, 120, 180, 240, 300].map((s) => new Date(t0 + s * 1000));
    for (const [i, createdAt] of times.entries())
      await prisma.auditLog.create({ data: { actorId: ownerId, action: "essay.review", entity: "Essay", entityId: `e2e-pace-${i}`, createdAt } });
    const pace = (await app.inject({ method: "GET", url: "/api/admin/grading/pace", headers: O })).json() as GradingPace;
    expect(pace.gradedToday).toBeGreaterThanOrEqual(6);
    expect(pace.byStaff.find((x) => x.name === "Sherzod")?.count).toBeGreaterThanOrEqual(6);
    expect(pace.avgSeconds).toBeGreaterThan(0);
    expect(pace.sample).toBeGreaterThanOrEqual(5);
  });

  it("navbat qatorlari: ism, qayerdan va id'lar (Saqlash va keyingisi uchun)", async () => {
    const st = await login(app, IDS.student, "Talaba");
    const essay = await prisma.essay.create({ data: { userId: st.userId, mode: "TEACHER", status: "SUBMITTED", prompt: "E2E mavzu", imageUrls: ["x.jpg"] } });
    try {
      const items = (await app.inject({ method: "GET", url: "/api/admin/grading/items", headers: O })).json() as GradingItem[];
      const mine = items.find((i) => i.id === essay.id);
      expect(mine).toMatchObject({ kind: "essay", group: "SENT", name: "Talaba", where: "E2E mavzu", pages: 1, ai: null, aiFailed: false });
      const q = (await app.inject({ method: "GET", url: "/api/admin/grading-queue", headers: O })).json() as GradingQueue;
      const sent = q.sources.find((s) => s.kind === "SENT");
      expect(sent && "ids" in sent && sent.ids).toContain(essay.id);
    } finally {
      await prisma.essay.delete({ where: { id: essay.id } });
    }
  });

  it("gaps: tanaffus (15 daqiqadan uzun) bitta ishga qo'shilmaydi", () => {
    const at = (s: number) => new Date(s * 1000);
    expect(gaps([at(0), at(100), at(100 + 3600), at(100 + 3600 + 50)])).toEqual([100, 50]);
    expect(gaps([at(5)])).toEqual([]);
  });
});
