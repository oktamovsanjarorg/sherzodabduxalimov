import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { currentMonth } from "@onatili/shared";
import { internalKey } from "@onatili/shared/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sameNames } from "../src/students/same-person";
import { BOT_TOKEN, OWNER, createApp, login } from "./helpers";

const prisma = new PrismaClient();
const TAG = "E2E-saqla";
const TG = { owner: 900001540, sibling: 900001541, mum: 900001542, kid: 900001543, dad: 900001544, keep: 900001545, drop: 900001546, friend: 900001547 };
const ids = Object.values(TG).map(BigInt);

async function cleanup() {
  await prisma.trashItem.deleteMany({ where: { OR: [{ title: { contains: TAG } }, { title: { contains: "Saqlov" } }] } });
  await prisma.externalTest.deleteMany({ where: { code: { startsWith: TAG } } });
  await prisma.user.deleteMany({ where: { OR: [{ telegramId: { in: ids } }, { firstName: { startsWith: TAG } }] } });
  await prisma.pendingParent.deleteMany({ where: { telegramId: { in: ids } } });
  await prisma.group.deleteMany({ where: { name: { startsWith: TAG } } });
}

describe("hisoblar birlashganda hech narsa yo'qolmaydi (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  const groups: string[] = [];
  const month = currentMonth();
  const req = (method: "GET" | "POST" | "PUT" | "DELETE", url: string, payload?: object) => app.inject({ method, url: `/api${url}`, headers: H, payload });
  const internal = (path: string, payload: object) =>
    app.inject({ method: "POST", url: `/api/internal/${path}`, headers: { "x-internal-key": internalKey(BOT_TOKEN) }, payload }).then((r) => r.json());
  const add = async (firstName: string, extra: object = {}): Promise<string> =>
    (await req("POST", "/admin/students", { firstName: `${TAG} ${firstName}`, ...extra })).json().studentId;
  const card = async (id: string) => (await req("GET", `/admin/students/${id}`)).json();
  const inviteOf = async (id: string) => (await card(id)).inviteUrl.split("start=s_")[1];
  const pay = async (studentId: string, amountUzs: number) => {
    await prisma.offlinePayment.deleteMany({ where: { studentId, month } });
    expect((await req("PUT", "/admin/offline-payments", { studentId, month, amountUzs })).statusCode).toBeLessThan(300);
  };
  const profile = (tg: number) => prisma.studentProfile.findFirstOrThrow({ where: { user: { telegramId: BigInt(tg) } } });

  beforeAll(async () => {
    await cleanup();
    app = await createApp();
    H = (await login(app, TG.owner, "Ega", OWNER)).headers;
    for (const n of [1, 2]) groups.push((await req("POST", "/admin/groups", { name: `${TAG} ${n}` })).json().id);
  });
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
    await app?.close();
  });

  it("ismlar: qisqa va to'liq yozuv bir odam, aka-uka va egizaklar boshqa-boshqa", () => {
    expect(sameNames("Ali", "Karimov Alisher")).toBe(true);
    expect(sameNames("Алишер Каримов", "Karimov Alisher")).toBe(true);
    expect(sameNames("Ali Karimov", "Vali Karimov")).toBe(false);
    expect(sameNames("Hasanboy Karimov", "Husanboy Karimov")).toBe(false);
  });

  it("aka-uka bitta telefondan havolasini ochsa: birinchisining yozuvi ikkinchisi bilan almashmaydi", async () => {
    const [ali, vali] = [
      await add("Ali", { lastName: "Karimov", groupId: groups[0] }),
      await add("Vali", { lastName: "Karimov", groupId: groups[1], phone: "998901540001" }),
    ];
    await pay(ali, 300_000);
    await pay(vali, 250_000);
    const from = { id: TG.sibling, first_name: "Telefon" };
    const second = await inviteOf(vali);
    expect((await internal("claim-student", { code: await inviteOf(ali), from })).status).toBe("claimed");
    expect(await internal("claim-student", { code: second, from })).toMatchObject({ status: "busy", name: `${TAG} Ali Karimov` });
    // Ukasining raqamini ulashsa ham birlashmaydi
    expect((await internal("user-phone", { from, contact: { phone_number: "998901540001", user_id: TG.sibling } })).status).toBe("saved");
    expect(await card(ali)).toMatchObject({ name: `${TAG} Ali Karimov`, telegramLinked: true, group: { id: groups[0] } });
    expect(await card(vali)).toMatchObject({ name: `${TAG} Vali Karimov`, telegramLinked: false, group: { id: groups[1] } });
    expect(await prisma.offlinePayment.count({ where: { studentId: { in: [ali, vali] } } })).toBe(2);
  });

  it("ustoz tarqatgan ota-ona havolasi o'quvchi botga ulangach ham ishlaydi", async () => {
    const kid = await add("Sora", { groupId: groups[0] });
    const c = await card(kid);
    const code = c.parentInviteUrl.split("start=p_")[1];
    expect((await internal("parent-pending", { from: { id: TG.mum, first_name: "Ona" }, code })).status).toBe("ok");
    await login(app, TG.kid, "Sora", undefined, { withParent: false, accepted: false, paid: false });
    expect((await internal("claim-student", { code: c.inviteUrl.split("start=s_")[1], from: { id: TG.kid, first_name: "Sora" } })).status).toBe("claimed");
    const from = { id: TG.mum, first_name: "Ona" };
    const contact = { phone_number: "998901540002", user_id: TG.mum };
    const taken = await internal("parent-pending/take", { telegramId: TG.mum });
    // Birinchi urinishda server xato bergan bo'lsa ham kod yo'qolmaydi, ota-ona raqamini qayta ulashadi
    expect(await internal("parent-pending/take", { telegramId: TG.mum })).toEqual(taken);
    expect((await internal("parent-link", { code: taken.code, from, contact })).status).toBe("created");
    expect(await internal("parent-pending/take", { telegramId: TG.mum })).toEqual({ code: null });
    expect((await internal("parent-pending", { from: { id: TG.dad, first_name: "Ota" }, code })).status).toBe("ok");
  });

  it("essesi bor o'quvchi do'stining havolasini bossa ham o'quvchi bo'lib qoladi", async () => {
    const friend = await login(app, TG.friend, "Dost", undefined, { withParent: false, accepted: false, paid: false });
    await prisma.essay.create({ data: { userId: friend.userId, prompt: "Mavzu", mode: "AI", status: "DRAFT" } });
    const code = (await profile(TG.kid)).parentLinkCode;
    const from = { id: TG.friend, first_name: "Dost" };
    expect((await internal("parent-link", { code, from, contact: { phone_number: "998901540003", user_id: TG.friend } })).status).toBe("created");
    expect((await prisma.user.findUniqueOrThrow({ where: { id: friend.userId } })).role).toBe("STUDENT");
  });

  it("ikki hisobda ham bor oyning to'lovi va korzinkadagi sinov natijasi qoladigan hisobda topiladi", async () => {
    for (const tg of [TG.keep, TG.drop]) await login(app, tg, "Saqlov", undefined, { withParent: false });
    const [keep, drop] = [await profile(TG.keep), await profile(TG.drop)];
    for (const s of [keep, drop]) await prisma.studentProfile.update({ where: { id: s.id }, data: { groupId: groups[0] } });
    await pay(keep.id, 200_000);
    await pay(drop.id, 300_000);
    const test = await prisma.externalTest.create({ data: { source: "CSV", code: `${TAG}1`, title: `${TAG} sinov`, questionCount: 1 } });
    const row = { key: "name:x", name: "Saqlov", correct: 1, wrong: 0, blank: 0, score: 1, maxScore: 1, percent: 100, answers: "c" };
    await prisma.externalResult.create({ data: { ...row, testId: test.id, studentId: drop.id } });
    expect((await req("DELETE", `/admin/external-tests/${test.id}`)).statusCode).toBe(200);

    expect((await req("POST", `/admin/students/${keep.id}/merge`, { dropStudentId: drop.id })).statusCode).toBe(200);
    expect((await prisma.offlinePayment.findMany({ where: { studentId: keep.id } })).map((p) => p.amountUzs)).toEqual([200_000]);
    const binned = await prisma.trashItem.findFirstOrThrow({ where: { kind: "OFFLINE_PAYMENT", title: { contains: "Saqlov" } } });
    expect(binned.title).toContain("300 000");
    // Yangisi olib tashlansa, korzinkadagisi qoladigan hisobga tiklanadi
    expect((await req("POST", `/admin/trash/${binned.id}/restore`)).statusCode).toBe(409);
    await prisma.offlinePayment.deleteMany({ where: { studentId: keep.id } });
    expect((await req("POST", `/admin/trash/${binned.id}/restore`)).statusCode).toBe(200);
    expect(await prisma.offlinePayment.findFirstOrThrow({ where: { studentId: keep.id } })).toMatchObject({ amountUzs: 300_000 });

    const t = await prisma.trashItem.findFirstOrThrow({ where: { entityId: test.id } });
    expect((await req("POST", `/admin/trash/${t.id}/restore`)).statusCode).toBe(200);
    expect((await prisma.externalResult.findFirstOrThrow({ where: { testId: test.id } })).studentId).toBe(keep.id);
  });
});
