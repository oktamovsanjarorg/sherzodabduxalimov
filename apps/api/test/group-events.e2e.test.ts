import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { OWNER, createApp, login } from "./helpers";

const prisma = new PrismaClient();
const TG = { owner: 900007201, student: 900007202, helper: 900007203 };
const TAG = "E2E-group-events";

async function cleanup() {
  await prisma.user.deleteMany({ where: { telegramId: { in: Object.values(TG).map(BigInt) } } });
  await prisma.group.deleteMany({ where: { name: { startsWith: TAG } } });
}

/** Kelgan/ketgan hisobi uchun: guruh qaysi yo'l bilan o'zgarsa ham kuni bazada qoladi; «Toʻlamadi» yozuvlari */
describe("guruhga qo'shilish, chiqish va arxiv kunlari (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  let id = "";
  let g1 = "";
  let g2 = "";
  const req = (method: "GET" | "POST" | "PATCH" | "DELETE", url: string, payload?: object, headers = H) =>
    app.inject({ method, url: `/api${url}`, headers, payload });
  const events = async () => (await prisma.studentGroupEvent.findMany({ where: { studentId: id }, orderBy: { at: "asc" } })).map((e) => e.kind);

  beforeAll(async () => {
    await cleanup();
    app = await createApp();
    H = (await login(app, TG.owner, "Ega", OWNER)).headers;
    await login(app, TG.student, "Bekzod", undefined, { paid: false });
    id = (await prisma.studentProfile.findFirstOrThrow({ where: { user: { telegramId: BigInt(TG.student) } } })).id;
    g1 = (await req("POST", "/admin/groups", { name: `${TAG} 1` })).json().id;
    g2 = (await req("POST", "/admin/groups", { name: `${TAG} 2` })).json().id;
  });
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
    await app?.close();
  });

  it("qo'shildi, o'tdi, chiqdi, qayta qo'shildi, arxiv, qaytdi; boshqa o'zgarishda yozuv yo'q", async () => {
    expect(await events()).toEqual([]);
    await req("POST", `/admin/groups/${g1}/students`, { studentIds: [id] });
    await req("PATCH", `/admin/students/${id}`, { groupId: g2 });
    await req("PATCH", `/admin/students/${id}`, { startedOn: "2026-12-01" });
    await req("PATCH", `/admin/students/${id}`, { groupId: null });
    await req("PATCH", `/admin/students/${id}`, { groupId: g1 });
    await req("POST", `/admin/offline-payments/students/${id}/finish`);
    await req("POST", `/admin/offline-payments/students/${id}/restore`);
    expect(await events()).toEqual(["JOINED", "MOVED", "LEFT", "JOINED", "ARCHIVED", "RETURNED"]);
    const moved = await prisma.studentGroupEvent.findFirstOrThrow({ where: { studentId: id, kind: "MOVED" } });
    expect(moved).toMatchObject({ groupId: g2, fromGroupId: g1 });
    // Vaqt UTC'da: Prisma yozganlari bilan bir xil
    expect(Math.abs(moved.at.getTime() - Date.now())).toBeLessThan(60_000);
  });

  it("«Toʻlamadi» yozuvlari: oy almashsa ham ko'rinadi, ota-ona raqami bilan; o'chirilgani auditda qoladi", async () => {
    await prisma.studentContact.create({ data: { studentId: id, relation: "Otasi", name: "Rahim", phone: "+998900002003" } });
    await req("POST", "/admin/payment-followups", { studentId: id, month: "2026-11", kind: "CALL", note: "Koʻtarmadi" });
    const last = (
      await req("POST", "/admin/payment-followups", { studentId: id, month: "2026-12", kind: "REASON", note: "maosh olgach toʻlaymiz dedi" })
    ).json();
    const list = async () => (await req("GET", `/admin/payment-followups/${id}`)).json();
    expect(await list()).toMatchObject({
      parents: [{ label: "Otasiga", phone: "+998900002003" }],
      notes: [
        { kind: "REASON", note: "maosh olgach toʻlaymiz dedi" },
        { kind: "CALL", note: "Koʻtarmadi" },
      ],
    });
    expect((await req("DELETE", `/admin/payment-followups/${last.id}`)).statusCode).toBe(200);
    expect((await list()).notes).toHaveLength(1);
    const kept = await prisma.auditLog.findFirstOrThrow({ where: { action: "payment.note-remove", entityId: id } });
    expect(kept.meta).toMatchObject({ note: "maosh olgach toʻlaymiz dedi" });
    // Toʻlov ruxsati yoʻq xodimga yopiq
    await login(app, TG.helper, "Yordamchi");
    await prisma.user.update({ where: { telegramId: BigInt(TG.helper) }, data: { role: "ASSISTANT", permissions: [] } });
    const A = (await login(app, TG.helper, "Yordamchi")).headers;
    expect((await req("GET", `/admin/payment-followups/${id}`, undefined, A)).statusCode).toBe(403);
  });
});
