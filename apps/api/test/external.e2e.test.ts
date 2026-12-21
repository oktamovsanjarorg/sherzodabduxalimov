import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { Queue } from "bullmq";
import { strFromU8, unzipSync } from "fflate";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildXlsx } from "../src/export/xlsx";
import { redisConnection } from "../src/media/queue";
import { NOTIFY_QUEUE, type NotifyJob } from "../src/notify/notify.service";
import { OWNER, createApp, login, parentTgId } from "./helpers";

const prisma = new PrismaClient();
const TG = { owner: 900001001, a: 900001002, b: 900001003 };
const queue = new Queue<NotifyJob>(NOTIFY_QUEUE, { prefix: "onatili-e2e", connection: redisConnection(process.env.REDIS_URL ?? "redis://localhost:6381") });

async function cleanup() {
  await prisma.externalTest.deleteMany({ where: { code: { in: ["E2ECSV1", "E2ECSV2", "E2EOMR_2026-09-01", "E2EOMR_2026-09-02"] } } });
  const tg = Object.values(TG).map(BigInt);
  await prisma.user.deleteMany({ where: { telegramId: { in: [...tg, ...Object.values(TG).map(parentTgId)] } } });
}

describe("Offline test natijalari: CSV import (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  let A: Record<string, string>;
  const req = (method: "GET" | "POST" | "PATCH" | "DELETE", url: string, payload?: object, headers = H) =>
    app.inject({ method, url: `/api${url}`, headers, payload });

  beforeAll(async () => {
    await cleanup();
    app = await createApp();
    H = (await login(app, TG.owner, "Ega", OWNER)).headers;
    A = (await login(app, TG.a, "Aziza", "aziza")).headers;
    await login(app, TG.b, "Bobur", "bobur_b");
  });
  afterAll(async () => {
    await cleanup();
    await queue.close();
    await prisma.$disconnect();
    await app?.close();
  });

  it("CSV: username, keyin ism bo'yicha topadi; qo'lda bog'lash qayta importda saqlanadi", async () => {
    const content = "Ism;Username;Q1;Q2;Q3;Jami\r\nBobur;bobur_b;1;1;0;2\r\nNotanish Odam;;0;1;1;2\r\n";
    const pv = (await req("POST", "/admin/external-tests/csv/preview", { fileName: "test-E2ECSV1-matritsa.csv", content })).json();
    expect(pv.test).toMatchObject({ code: "E2ECSV1", source: "CSV", questionCount: 3 });
    expect(pv.rows[0].match).toMatchObject({ how: "username" });
    expect(pv.rows[1].match).toBeNull();

    const im = (await req("POST", "/admin/external-tests/csv/import", { fileName: "test-E2ECSV1-matritsa.csv", title: "Diagnostika", content })).json();
    const d = (await req("GET", `/admin/external-tests/${im.id}`)).json();
    const stranger = d.rows.find((r: { name: string }) => r.name === "Notanish Odam");
    const bobur = d.rows.find((r: { name: string }) => r.name === "Bobur").student.id;
    expect((await req("PATCH", `/admin/external-tests/${im.id}/results/${stranger.id}`, { studentId: bobur })).statusCode).toBe(200);
    await req("POST", "/admin/external-tests/csv/import", { fileName: "test-E2ECSV1-matritsa.csv", title: "Diagnostika", content });
    const again = (await req("GET", `/admin/external-tests/${im.id}`)).json();
    expect(again.rows.find((r: { name: string }) => r.name === "Notanish Odam")).toMatchObject({ manualMatch: true, student: { id: bobur } });

    // «Ro'yxatda yo'q (begona)»: bog'lanmagan sanalmaydi, qayta importda saqlanadi; uzilsa yana topilmagan bo'ladi
    expect((await req("PATCH", `/admin/external-tests/${im.id}/results/${stranger.id}`, { studentId: bobur, outsider: true })).statusCode).toBe(400);
    expect((await req("PATCH", `/admin/external-tests/${im.id}/results/${stranger.id}`, { studentId: null, outsider: true })).statusCode).toBe(200);
    await req("POST", "/admin/external-tests/csv/import", { fileName: "test-E2ECSV1-matritsa.csv", title: "Diagnostika", content });
    const out = (await req("GET", `/admin/external-tests/${im.id}`)).json();
    expect(out).toMatchObject({ outsiders: 1, matched: 1, audience: { students: 1 } });
    expect(out.rows.find((r: { name: string }) => r.name === "Notanish Odam")).toMatchObject({ outsider: true, student: null });
    await req("PATCH", `/admin/external-tests/${im.id}/results/${stranger.id}`, { studentId: null });
    expect((await req("GET", `/admin/external-tests/${im.id}`)).json()).toMatchObject({ outsiders: 0 });
    await req("PATCH", `/admin/external-tests/${im.id}/results/${stranger.id}`, { studentId: bobur });

    const rank = (await req("GET", "/admin/external-tests/ranking")).json();
    expect(rank.find((r: { studentId: string }) => r.studentId === bobur)).toMatchObject({ tests: 2 });
  });

  it("tahlil; o'quvchi va ota-ona natijani faqat e'lon qilingach ko'radi, xabarda natija yo'q", async () => {
    const content = "Ism;Username;Q1;Q2;Q3;Q4;Jami\nAziza;aziza;1;1;0;1;3\n";
    const im = (await req("POST", "/admin/external-tests/csv/import", { fileName: "E2ECSV2.csv", title: "Mock #3", content })).json();
    expect(im).toMatchObject({ created: 1, matched: 1 });
    const d = (await req("GET", `/admin/external-tests/${im.id}`)).json();
    expect(d).toMatchObject({ participants: 1, matched: 1, avgPercent: 75 });
    expect(d.stats.questions[0]).toMatchObject({ q: 1, correctPct: 100 });
    expect(d.stats.questions[2]).toMatchObject({ q: 3, correctPct: 0, blankPct: 0 });
    expect(d.rows.map((r: { rank: number }) => r.rank)).toEqual([1]);

    // Import qilingan natija hali yopiq: xodim tekshirib, «E'lon qilish»ni bosmaguncha
    const P = (await login(app, Number(parentTgId(TG.a)), "Ota")).headers;
    const childTests = async () => {
      const [c] = (await req("GET", "/me/children", undefined, P)).json();
      return (await req("GET", `/me/children/${c.id}`, undefined, P)).json().tests.map((t: { title: string }) => t.title);
    };
    expect(d.publishedAt).toBeNull();
    expect(d.audience).toEqual({ students: 1, parents: 1 });
    expect((await req("GET", "/me/external", undefined, A)).json()).toEqual([]);
    expect((await req("GET", `/me/external/${d.rows[0].id}`, undefined, A)).statusCode).toBe(404);
    expect(await childTests()).not.toContain("Mock #3");

    await queue.obliterate({ force: true });
    expect((await req("POST", `/admin/external-tests/${im.id}/notify`)).json()).toEqual({ students: 1, parents: 1, already: false });
    expect((await req("GET", `/admin/external-tests/${im.id}`)).json().publishedAt).not.toBeNull();
    const mine = (await req("GET", "/me/external", undefined, A)).json();
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ title: "Mock #3", percent: 75, rank: 1, participants: 1 });
    const one = (await req("GET", `/me/external/${mine[0].id}`, undefined, A)).json();
    expect(one).toMatchObject({ answers: "ccwc", avgPercent: 75 });
    expect(await childTests()).toContain("Mock #3");
    // Ota-ona farzandining natija sahifasini ham ochadi
    expect((await req("GET", `/me/external/${mine[0].id}`, undefined, P)).json()).toMatchObject({ answers: "ccwc" });
    const texts = (await queue.getJobs(["waiting", "delayed"])).map((j) => j.data.text);
    expect(texts).toHaveLength(2);
    for (const t of texts) {
      expect(t).not.toMatch(/75|%|ball/);
      expect(t).toMatch(/ilovada/i);
    }
    // Ikkinchi marta: hech kimga qayta yuborilmaydi
    expect((await req("POST", `/admin/external-tests/${im.id}/notify`)).json()).toEqual({ students: 0, parents: 0, already: true });
  });

  it("Excel (.xlsx) CSV bilan bir xil o'qiladi; PDF, eski Excel va ichi mos kelmagan fayl tushunarli sabab bilan rad", async () => {
    const head = ["Экзамен", "Имя", "Sertifikat -1-32"];
    for (let q = 1; q <= 49; q++) head.push(`Q ${q} Options`, `Q ${q} Key`, `Q ${q} Marks`);
    const line = (name: string, k: number) => ["E2E", name, "0", ...Array.from({ length: 49 }, (_, q) => ["A", "A", q < k ? "1" : "0"]).flat()];
    const table = [head, line("Aziza", 30), line("Bobur, Karimov", 10)];
    const content = table.map((r) => r.map((c) => (c.includes(",") ? `"${c}"` : c)).join(",")).join("\n");
    // Excel'da raqamlar son bo'lib saqlanadi
    const xlsx = buildXlsx([
      { name: "Natija", columns: head.map((header) => ({ header })), rows: table.slice(1).map((r) => r.map((c) => (/^\d+$/.test(c) ? Number(c) : c))) },
    ]);
    const preview = async (b: object) => (await req("POST", "/admin/external-tests/csv/preview", { title: null, ...b })).json();
    const fromCsv = await preview({ fileName: "E2EXLSX_2026-09-01.csv", content });
    const fromXlsx = await preview({ fileName: "E2EXLSX_2026-09-01.xlsx", base64: xlsx.toString("base64") });
    expect(fromXlsx.test).toMatchObject({ code: "E2EXLSX_2026-09-01", questionCount: fromCsv.test.questionCount });
    expect(fromXlsx.rows).toEqual(fromCsv.rows);
    expect(fromXlsx.rows.map((r: { name: string }) => r.name)).toEqual(["Aziza", "Bobur, Karimov"]);
    // CSV ham base64 bo'lib kelishi mumkin (BOM bilan)
    const bom = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(content)]);
    expect((await preview({ fileName: "E2EXLSX_2026-09-01.csv", base64: bom.toString("base64") })).rows).toEqual(fromCsv.rows);

    const reject = async (fileName: string, bytes: Buffer) => {
      const r = await req("POST", "/admin/external-tests/csv/preview", { fileName, title: null, base64: bytes.toString("base64") });
      expect(r.statusCode).toBe(400);
      return r.json().message as string;
    };
    const pdf = Buffer.from("%PDF-1.7 natijalar");
    expect(await reject("natija.pdf", pdf)).toMatch(/eksport qiling/);
    expect(await reject("natija.csv", pdf)).toMatch(/PDF/);
    expect(await reject("natija.xls", Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 1, 2]))).toMatch(/\.xlsx/);
    expect(await reject("natija.xlsx", Buffer.from(content))).toMatch(/Excel emas/);
    expect(await reject("natija.docx", xlsx)).toMatch(/Word/);
    expect(await prisma.externalTest.count({ where: { code: "E2EXLSX_2026-09-01" } })).toBe(0);
  });

  it("ruxsat: o'quvchi admin endpointini ocholmaydi, boshqaning natijasini ko'rmaydi", async () => {
    expect((await req("GET", "/admin/external-tests", undefined, A)).statusCode).toBe(403);
    const other = await prisma.externalResult.findFirst({ where: { name: "Bobur" } });
    expect((await req("GET", `/me/external/${other!.id}`, undefined, A)).statusCode).toBe(404);
  });

  it("skaner eksporti: bo'limlar, Rasch tahlili; esse umumiy ballni sertifikatdagidek o'zgartiradi va qayta importda saqlanadi", async () => {
    // Ona tili formati: 49 katak. Aziza 30 ta to'g'ri, Bobur 10 ta
    const head = ["Экзамен", "Имя", "Sertifikat -1-32"];
    for (let q = 1; q <= 49; q++) head.push(`Q ${q} Options`, `Q ${q} Key`, `Q ${q} Marks`);
    const line = (name: string, k: number) => ["E2E", name, "0", ...Array.from({ length: 49 }, (_, q) => ["A", "A", q < k ? "1" : "0"]).flat()].join(",");
    const content = [head.join(","), line("Aziza", 30), line("Bobur", 10)].join("\n");
    const body = { fileName: "E2EOMR_2026-09-01.csv", title: null, content };
    const im = (await req("POST", "/admin/external-tests/csv/import", body)).json();
    const d = (await req("GET", `/admin/external-tests/${im.id}`)).json();
    expect(d.title).toBe("E2E · 01.09.2026");
    expect(d.sections.map((s: { title: string }) => s.title)).toContain("Oʻqish savodxonligi");
    expect(d.rasch).toMatchObject({ calibrated: false, n: 2 });
    expect(d.rasch.items).toHaveLength(49);
    const az = d.rows.find((r: { name: string }) => r.name === "Aziza");
    expect(az.sectionScores.reduce((s: number, x: { points: number }) => s + x.points, 0)).toBeCloseTo(az.testScore, 2);
    expect(az.scaledScore).toBe(az.testScore);

    // Esse: 24 ballik 17,5 → 62; umumiy = (test + 62) / 2
    expect((await req("POST", `/admin/external-tests/${im.id}/essays`, { items: [{ resultId: az.id, score: 25 }] })).statusCode).toBe(400);
    expect((await req("POST", `/admin/external-tests/${im.id}/essays`, { items: [{ resultId: az.id, score: 17.5 }] })).statusCode).toBe(200);
    const total = Math.round(((az.testScore + 62) / 2) * 100) / 100;
    await prisma.externalTest.update({ where: { id: im.id }, data: { publishedAt: new Date(), essayPublishedAt: new Date() } });
    const mine = (await req("GET", `/me/external/${az.id}`, undefined, A)).json();
    expect(mine).toMatchObject({ essayScore: 17.5, testScore: az.testScore, scaledScore: total });
    expect(mine.questions).toHaveLength(49);
    expect(mine.questions.reduce((s: number, q: { points: number }) => s + q.points, 0)).toBeCloseTo(az.testScore, 1);
    expect(mine.questions[0].section).toBe("Tilshunoslik nazariyasi");

    // Esse fayli: moslab qaytaradi (saqlamaydi); 75 lik ball 24 likka, boshqa guruhdagi ism alohida
    const file = Buffer.from("Ism;Ball\nBobur;62\nBegona Odam;40\n").toString("base64");
    const ef = (await req("POST", `/admin/external-tests/${im.id}/essays/file`, { fileName: "esse.csv", base64: file })).json();
    expect(ef).toMatchObject({ items: [{ name: "Bobur", score24: 17.5 }], unmatched: ["Begona Odam"], missing: 1, bad: [] });

    await req("POST", "/admin/external-tests/csv/import", body);
    const again = (await req("GET", `/admin/external-tests/${im.id}`)).json().rows.find((r: { name: string }) => r.name === "Aziza");
    expect(again).toMatchObject({ essayScore: 17.5, scaledScore: total });

    // Excel: barcha natijalar, Milliy ustunlari va bo'limlar; o'quvchiga yopiq
    expect((await req("GET", `/admin/external-tests/${im.id}/results.xlsx`, undefined, A)).statusCode).toBe(403);
    const x = await req("GET", `/admin/external-tests/${im.id}/results.xlsx`);
    expect(x.statusCode).toBe(200);
    expect(x.headers["content-disposition"]).toContain("filename*=UTF-8''natijalar-2026-09-01.xlsx");

    // Imzolangan havola: sarlavhasiz ochiladi (brauzer o'zi saqlaydi), faqat shu test uchun; bot=true: ustozning chatiga ham ketadi
    await queue.obliterate({ force: true });
    const link = (await req("POST", "/admin/downloads/link", { kind: "external-results", id: im.id })).json();
    expect(link.bot).toBe(true);
    const viaLink = await app.inject({ method: "GET", url: link.url });
    expect(viaLink.statusCode).toBe(200);
    expect(viaLink.headers["content-disposition"]).toContain("filename*=UTF-8''natijalar-2026-09-01.xlsx");
    expect(viaLink.rawPayload.equals(x.rawPayload)).toBe(true);
    await app.inject({ method: "GET", url: link.url }); // qayta ochish: ikkinchi marta yuborilmaydi
    const docs = (await queue.getJobs(["waiting", "delayed", "active"])).filter((j) => j.data.document);
    expect(docs).toHaveLength(1);
    expect(docs[0].data.chatId).toBe(String(TG.owner));
    expect(docs[0].data.document?.name).toBe("natijalar-2026-09-01.xlsx");
    expect(Buffer.from(docs[0].data.document?.base64 ?? "", "base64").equals(x.rawPayload)).toBe(true);
    expect(docs[0].data.text).toContain("natijalar");
    expect((await app.inject({ method: "GET", url: link.url.slice(0, -3) + "abc" })).statusCode).toBe(401);
    expect((await app.inject({ method: "GET", url: "/api/admin/downloads/file" })).statusCode).toBe(401);
    expect((await req("POST", "/admin/downloads/link", { kind: "external-results", id: im.id }, A)).statusCode).toBe(403);
    expect((await req("POST", "/admin/downloads/link", { kind: "nomalum", id: "" })).statusCode).toBe(403);
    await queue.obliterate({ force: true });
    const files = unzipSync(new Uint8Array(x.rawPayload));
    const strings = strFromU8(files["xl/sharedStrings.xml"]);
    for (const w of ["Aziza", "Bobur", "Umumiy ball", "Daraja", "Oʻqish savodxonligi", "Esse (24)"]) expect(strings).toContain(w);
    const sheet = strFromU8(files["xl/worksheets/sheet1.xml"]);
    // Sarlavha + 2 o'quvchi; Aziza birinchi (foizi yuqori), esse 17,5 son bo'lib turadi
    expect(sheet.match(/<row /g)).toHaveLength(3);
    expect(sheet).toContain("<v>17.5</v>");
    // Umumiy ball bo'yicha: Aziza (esse bilan) birinchi qatorda
    expect(sheet.indexOf("<v>17.5</v>")).toBeLessThan(sheet.indexOf('<row r="3"'));
  });

  it("qayta hisoblash: test bali saqlangan javoblardan, esse bilan; hech kimning bali pasaymaydi, o'quvchi ocholmaydi", async () => {
    const head = ["Экзамен", "Имя", "Sertifikat -1-32"];
    for (let q = 1; q <= 49; q++) head.push(`Q ${q} Options`, `Q ${q} Key`, `Q ${q} Marks`);
    const line = (name: string, k: number) => ["E2E", name, "0", ...Array.from({ length: 49 }, (_, q) => ["A", "A", q < k ? "1" : "0"]).flat()].join(",");
    const content = [head.join(","), line("Aziza", 30), line("Bobur", 10)].join("\n");
    const { id } = (await req("POST", "/admin/external-tests/csv/import", { fileName: "E2EOMR_2026-09-02.csv", title: null, content })).json();
    type Row = { id: string; name: string; testScore: number; essayScore: number | null; scaledScore: number };
    const rows = async () => (await req("GET", `/admin/external-tests/${id}`)).json().rows as Row[];
    const pick = (rs: Row[], n: string) => rs.find((r) => r.name === n)!;
    const fresh = await rows();
    const az = pick(fresh, "Aziza");
    const bob = pick(fresh, "Bobur");
    await req("POST", `/admin/external-tests/${id}/essays`, { items: [{ resultId: az.id, score: 17.5 }] });

    // Eski formula: Azizaning test bali pastroq saqlangan; Boburniki esa yangi hisobdan baland (pasaytirilmasligi kerak)
    await prisma.externalResult.update({ where: { id: az.id }, data: { testScore: az.testScore - 5, scaledScore: 1, grade: null } });
    await prisma.externalResult.update({ where: { id: bob.id }, data: { testScore: bob.testScore + 10, scaledScore: bob.testScore + 10 } });

    expect((await req("POST", `/admin/external-tests/${id}/regrade`, undefined, A)).statusCode).toBe(403);
    const res = (await req("POST", `/admin/external-tests/${id}/regrade`)).json();
    expect(res).toMatchObject({ total: 2, raised: 1, lowered: 0, unchanged: 1 });

    const after = await rows();
    expect(pick(after, "Aziza")).toMatchObject({ testScore: az.testScore, essayScore: 17.5, scaledScore: Math.round(((az.testScore + 62) / 2) * 100) / 100 });
    expect(pick(after, "Bobur")).toMatchObject({ testScore: bob.testScore + 10, scaledScore: bob.testScore + 10 });
    const log = await prisma.auditLog.findFirst({ where: { action: "external.regrade", entityId: id } });
    expect(log?.meta).toMatchObject({ total: 2, raised: 1, lowered: 0 });
  });

  it("o'chirilgan test korzinkaga tushadi va natijalari bilan tiklanadi; o'quvchini barcha testlardan qidirish", async () => {
    const content = "Ism;Username;Q1;Q2;Q3;Q4;Jami\nAziza;aziza;1;1;0;1;3\n";
    const body = { fileName: "E2ECSV2.csv", title: "Mock #3", content };
    const { id } = (await req("POST", "/admin/external-tests/csv/import", body)).json();
    const found = async (q: string) =>
      (await req("GET", `/admin/external-tests/find?q=${encodeURIComponent(q)}`)).json().map((r: { testId: string }) => r.testId);
    const mine = async () => (await req("GET", "/me/external", undefined, A)).json().map((r: { title: string }) => r.title);
    const trashItem = async () =>
      (await req("GET", "/admin/trash")).json().find((x: { kind: string; title: string }) => x.kind === "EXTERNAL_TEST" && x.title === "Mock #3");

    // Qidiruv: ism yoki @username, katta-kichik harfsiz; 1 harf — qidirmaydi; o'quvchiga yopiq
    expect(await found("AZIZ")).toContain(id);
    expect(await found("@aziza")).toContain(id);
    expect(await found("a")).toEqual([]);
    expect((await req("GET", "/admin/external-tests/find?q=aziza", undefined, A)).statusCode).toBe(403);

    expect((await req("DELETE", `/admin/external-tests/${id}`)).statusCode).toBe(200);
    expect((await req("GET", "/admin/external-tests")).json().tests.map((t: { id: string }) => t.id)).not.toContain(id);
    expect(await mine()).not.toContain("Mock #3");
    expect(await found("aziza")).not.toContain(id);
    const item = await trashItem();
    expect(item.rows).toBeGreaterThanOrEqual(2); // test + natija

    expect((await req("POST", `/admin/trash/${item.id}/restore`)).statusCode).toBe(200);
    expect((await req("GET", `/admin/external-tests/${id}`)).json()).toMatchObject({ participants: 1, matched: 1 });
    expect(await mine()).toContain("Mock #3");

    // O'chirib, shu faylni qayta import qilgan bo'lsa: eskisini tiklash tushunarli xato beradi
    await req("DELETE", `/admin/external-tests/${id}`);
    await req("POST", "/admin/external-tests/csv/import", body);
    const again = await trashItem();
    const r = await req("POST", `/admin/trash/${again.id}/restore`);
    expect(r.statusCode).toBe(409);
    expect(r.json().message).toMatch(/qayta import/);
    await req("DELETE", `/admin/trash/${again.id}`);
  });
});
