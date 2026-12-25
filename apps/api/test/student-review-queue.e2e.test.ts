import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import type { NewcomerRow } from "@onatili/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { archiveStale } from "../src/students/inbox-archive";
import { OWNER, createApp, login, parentTgId } from "./helpers";

const prisma = new PrismaClient();
const TAG = "E2E-queue";
const TG = { owner: 900003001, fresh: 900003002, old: 900003003, stale: 900003004, busy: 900003005, dupA: 900003006, dupB: 900003007 };
const DAY = 86_400_000;

async function cleanup() {
  const tg = Object.values(TG).flatMap((t) => [BigInt(t), parentTgId(t)]);
  await prisma.user.deleteMany({ where: { telegramId: { in: tg } } });
  await prisma.group.deleteMany({ where: { name: { startsWith: TAG } } });
}

describe("Ko'rib chiqish navbati: faol / eski / arxiv (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  const ids: Record<string, string> = {};
  const req = (method: "GET" | "POST", url: string, payload?: object) => app.inject({ method, url: `/api${url}`, headers: H, payload });
  const view = async (v: string) =>
    (await req("GET", `/admin/students/new?view=${v}`)).json() as {
      total: number;
      counts: Record<string, number>;
      rows: NewcomerRow[];
    };
  const ago = (days: number) => new Date(Date.now() - days * DAY);

  beforeAll(async () => {
    await cleanup();
    app = await createApp();
    H = (await login(app, TG.owner, "Ega", OWNER)).headers;
    for (const k of ["fresh", "old", "stale", "busy"] as const) {
      const l = await login(app, TG[k], `${TAG} ${k}`, undefined, { withParent: false, accepted: false });
      const sp = await prisma.studentProfile.findUniqueOrThrow({ where: { userId: l.userId } });
      ids[k] = sp.id;
      const days = { fresh: 2, old: 45, stale: 120, busy: 120 }[k];
      const t = ago(days);
      await prisma.user.update({ where: { id: l.userId }, data: { lastAppAt: t, lastBotAt: t, createdAt: t } });
      await prisma.studentProfile.update({ where: { id: sp.id }, data: { createdAt: t } });
      if (k === "busy") await prisma.essay.create({ data: { userId: l.userId, prompt: "x" } });
    }
    for (const k of ["dupA", "dupB"] as const) {
      const l = await login(app, TG[k], "Takror Familiya", undefined, { withParent: false, accepted: false });
      ids[k] = (await prisma.studentProfile.findUniqueOrThrow({ where: { userId: l.userId } })).id;
    }
  });
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
    await app?.close();
  });

  it("faol navbatda faqat oxirgi 30 kundagilar, eskilari alohida", async () => {
    const a = await view("active");
    const o = await view("old");
    expect(a.rows.map((r) => r.studentId)).toContain(ids.fresh);
    expect(a.rows.map((r) => r.studentId)).not.toContain(ids.old);
    expect(o.rows.map((r) => r.studentId)).toEqual(expect.arrayContaining([ids.old, ids.stale]));
    expect(a.total).toBe(a.counts.active);
    expect(a.counts.old).toBe(o.rows.length);
  });

  it("takroriy ism belgilanadi", async () => {
    const a = await view("active");
    expect(a.rows.find((r) => r.studentId === ids.dupA)?.duplicateOf).toMatchObject([{ studentId: ids.dupB, groupName: null, reasons: ["NAME"] }]);
  });

  it("birlashtirish taklifi: sababi, guruhi va nimasi borligi haqiqiy yoziladi", async () => {
    const g = await prisma.group.create({ data: { name: `${TAG} ro'yxat` } });
    const placeholder = async (firstName: string, lastName: string) =>
      (await req("POST", "/admin/students", { firstName, lastName, groupId: g.id })).json().studentId;
    const same = await placeholder("Takror", "Familiya");
    const similar = await placeholder("Takrorbek", "Familiya");
    await prisma.attendance.create({ data: { studentId: same, groupId: g.id, date: new Date("2026-12-01T00:00:00Z"), status: "PRESENT" } });
    await prisma.user.updateMany({ where: { student: { id: { in: [ids.dupA, ids.dupB].flatMap((x) => x ?? []) } } }, data: { phone: "+998901239900" } });
    const row = (await view("active")).rows.find((r) => r.studentId === ids.dupA);
    expect(row?.matches).toMatchObject([
      { studentId: same, reasons: ["NAME"], groupName: `${TAG} ro'yxat`, hasAttendance: true, hasPayments: false },
      { studentId: similar, reasons: ["SIMILAR_NAME"], hasAttendance: false },
    ]);
    expect(row?.duplicateOf[0]?.reasons).toEqual(["PHONE", "NAME"]);
    await prisma.user.deleteMany({ where: { student: { id: { in: [same, similar] } } } });
  });

  it("90 kundan ko'p faolsiz va hech narsa qilmagan o'quvchi arxivga o'tadi, boshqalar joyida qoladi", async () => {
    const n = await archiveStale(prisma);
    expect(n).toBeGreaterThanOrEqual(1);
    expect((await prisma.studentProfile.findUniqueOrThrow({ where: { id: ids.stale } })).archivedAt).not.toBeNull();
    expect((await prisma.studentProfile.findUniqueOrThrow({ where: { id: ids.old } })).archivedAt).toBeNull();
    expect((await prisma.studentProfile.findUniqueOrThrow({ where: { id: ids.fresh } })).archivedAt).toBeNull();
    expect((await prisma.studentProfile.findUniqueOrThrow({ where: { id: ids.busy } })).archivedAt).toBeNull(); // essesi bor: arxivga tushmaydi
    expect(await archiveStale(prisma)).toBe(0); // takror ishga tushirish zarar qilmaydi
    expect((await view("archive")).rows.map((r) => r.studentId)).toContain(ids.stale);
  });

  it("ommaviy amal: arxivga, qaytarish, guruhga qo'shish, rad etish", async () => {
    const r1 = await req("POST", "/admin/students/review-bulk", { ids: [ids.old, ids.fresh], action: "archive" });
    expect(r1.json()).toEqual({ done: 2, skipped: 0 });
    expect((await view("archive")).rows.map((r) => r.studentId)).toEqual(expect.arrayContaining([ids.old, ids.fresh]));
    expect((await req("POST", "/admin/students/review-bulk", { ids: [ids.old], action: "restore" })).json().done).toBe(1);
    const g = await prisma.group.create({ data: { name: `${TAG} guruh`, isActive: true } });
    const r2 = await req("POST", "/admin/students/review-bulk", { ids: [ids.old, ids.fresh], action: "group", groupId: g.id });
    expect(r2.json().done).toBe(2);
    expect((await prisma.studentProfile.findUniqueOrThrow({ where: { id: ids.fresh } })).archivedAt).toBeNull();
    expect((await prisma.studentProfile.findUniqueOrThrow({ where: { id: ids.fresh } })).groupId).toBe(g.id);
    // qabul qilingan odamga qayta tegilmaydi
    expect((await req("POST", "/admin/students/review-bulk", { ids: [ids.fresh], action: "reject" })).json()).toEqual({ done: 0, skipped: 1 });
    const r3 = await req("POST", "/admin/students/review-bulk", { ids: [ids.dupA], action: "reject" });
    expect(r3.json().done).toBe(1);
    expect((await prisma.user.findFirstOrThrow({ where: { student: { id: ids.dupA } } })).isBlocked).toBe(true);
  });
});
