import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { OWNER, createApp, login } from "./helpers";

const prisma = new PrismaClient();
const TG = { owner: 900007101, a: 900007102, b: 900007103 };
const CODES = ["E2EKEY_2026-12-13", "E2EKEY2_2026-12-13", "E2EKEYM_2026-12-13", "E2EKEYM2_2026-12-13", "E2EKEYOLD"];

async function cleanup() {
  await prisma.trashItem.deleteMany({ where: { kind: "EXTERNAL_TEST", title: { startsWith: "E2EKEY" } } });
  await prisma.externalTest.deleteMany({ where: { code: { in: CODES } } });
  await prisma.user.deleteMany({ where: { telegramId: { in: Object.values(TG).map(BigInt) } } });
}

type Row = { id: string; name: string; correct: number; testScore: number; essayScore: number | null; scaledScore: number; answers: string };

/**
 * Skaner fayli (49 katak, Ona tili): har o'quvchi uchun 49 harf; kalit hamma savolda "A", faqat key bilan berilgani boshqacha.
 * Marks fayldagidek: harf kalitga teng bo'lsa 1.
 */
function scanner(rows: [string, string][], key: Record<number, string> = {}) {
  const head = ["Экзамен", "Имя", "Sertifikat -1-32"];
  for (let q = 1; q <= 49; q++) head.push(`Q ${q} Options`, `Q ${q} Key`, `Q ${q} Marks`);
  const line = ([name, picks]: [string, string]) => {
    const cells = Array.from({ length: 49 }, (_, i) => {
      const k = key[i + 1] ?? "A";
      const p = picks[i] === "-" ? "" : picks[i];
      return [p, k, p === k ? "1" : "0"];
    });
    return ["E2EKEY", name, "0", ...cells.flat()].join(",");
  };
  return [head.join(","), ...rows.map(line)].join("\n");
}
// Aziza: 1–30 "A" (to'g'ri), 31-dan "B"; Bobur: 1–10 "A", 11–20 "B", qolgani bo'sh
const AZIZA = "A".repeat(30) + "B".repeat(19);
const BOBUR = "A".repeat(10) + "B".repeat(10) + "-".repeat(29);

describe("Offline test: kalitni tahrirlash, qayta yuklash, takrorni birlashtirish (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  const req = (method: "GET" | "POST" | "PATCH", url: string, payload?: object, headers = H) => app.inject({ method, url: `/api${url}`, headers, payload });
  const rows = async (id: string) => (await req("GET", `/admin/external-tests/${id}`)).json().rows as Row[];
  const pick = (rs: Row[], n: string) => rs.find((r) => r.name === n) as Row;
  const upload = (fileName: string, content: string, targetId?: string) =>
    req("POST", "/admin/external-tests/csv/import", { fileName, title: null, content, targetId }).then((r) => r.json() as Promise<{ id: string }>);

  beforeAll(async () => {
    await cleanup();
    app = await createApp();
    H = (await login(app, TG.owner, "Ega", OWNER)).headers;
    await login(app, TG.a, "Aziza", "aziza_k");
    await login(app, TG.b, "Bobur", "bobur_k");
  });
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
    await app?.close();
  });

  it("kalitni o'zgartirish va savolni bekor qilish: test bali qayta hisoblanadi (pasayishi ham mumkin), esse qoladi, xabar yo'q", async () => {
    const { id } = await upload(
      "E2EKEY_2026-12-13.csv",
      scanner([
        ["Aziza", AZIZA],
        ["Bobur", BOBUR],
      ]),
    );
    const d = (await req("GET", `/admin/external-tests/${id}`)).json();
    expect(d.answerKey.slice(0, 2)).toEqual(["A", "A"]);
    const before = await rows(id);
    const az = pick(before, "Aziza");
    await req("POST", `/admin/external-tests/${id}/essays`, { items: [{ resultId: az.id, score: 17.5 }] });

    // 1–5 savol kaliti "B": Aziza 5 ta to'g'risini yo'qotadi, Bobur ham (u 1–10 "A")
    const res = await req("PATCH", `/admin/external-tests/${id}/key`, { changes: [1, 2, 3, 4, 5].map((q) => ({ q, key: "b" })) });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ total: 2, lowered: 2, keyEdits: { "1": "B", "5": "B" } });
    const after = await rows(id);
    expect(pick(after, "Aziza")).toMatchObject({ correct: 25, essayScore: 17.5 });
    expect(pick(after, "Aziza").answers.slice(0, 6)).toBe("wwwwwc");
    expect(pick(after, "Aziza").testScore).toBeLessThan(az.testScore);
    expect(pick(after, "Aziza").scaledScore).toBe(Math.round(((pick(after, "Aziza").testScore + 62) / 2) * 100) / 100);

    // Asl kalitga qaytarish va 49-savolni bekor qilish: hammaga to'g'ri
    await req("PATCH", `/admin/external-tests/${id}/key`, {
      changes: [...[1, 2, 3, 4, 5].map((q) => ({ q, key: null as string | null })), { q: 49, key: "annul" }],
    });
    const back = await rows(id);
    expect(pick(back, "Aziza")).toMatchObject({ correct: 31, essayScore: 17.5 });
    expect(pick(back, "Bobur").answers.at(-1)).toBe("c");
    expect((await req("GET", `/admin/external-tests/${id}`)).json().keyEdits).toEqual({ "49": "annul" });

    const bad = await req("PATCH", `/admin/external-tests/${id}/key`, { changes: [{ q: 50, key: "A" }] });
    expect(bad.statusCode).toBe(400);
    const log = await prisma.auditLog.findFirst({ where: { action: "external.key", entityId: id }, orderBy: { createdAt: "asc" } });
    expect(log?.meta).toMatchObject({ before: {}, after: { "1": "B" }, total: 2, lowered: 2 });
    const t = await prisma.externalTest.findUniqueOrThrow({ where: { id } });
    expect(t.notifiedAt).toBeNull();
  });

  it("qayta yuklash: boshqa nomli fayl tanlangan testga yoziladi; ism boshqacha yozilgan bo'lsa ham esse o'quvchi bo'yicha qoladi", async () => {
    const { id } = await upload(
      "E2EKEY2_2026-12-13.csv",
      scanner([
        ["Aziza", AZIZA],
        ["Bobur", BOBUR],
      ]),
    );
    const az = pick(await rows(id), "Aziza");
    await req("POST", `/admin/external-tests/${id}/essays`, { items: [{ resultId: az.id, score: 20 }] });
    await req("PATCH", `/admin/external-tests/${id}/key`, { changes: [{ q: 49, key: "annul" }] });

    // Ustoz kalitni skanerda o'zgartirib (1-savol "B"), boshqa nom bilan eksport qildi; Aziza ismi "Aziza." bo'lib qolgan
    const content = scanner(
      [
        ["Aziza.", AZIZA],
        ["Bobur", BOBUR],
      ],
      { 1: "B" },
    );
    const pv = (await req("POST", "/admin/external-tests/csv/preview", { fileName: "E2EKEY-yangi.csv", title: null, content, targetId: id })).json();
    expect(pv.test).toMatchObject({ alreadyImported: true, target: { id } });
    const im = await upload("E2EKEY-yangi.csv", content, id);
    expect(im.id).toBe(id);
    expect(await prisma.externalTest.count({ where: { code: "E2EKEY-yangi" } })).toBe(0);
    const rs = await rows(id);
    expect(rs).toHaveLength(2);
    expect(pick(rs, "Aziza.")).toMatchObject({ id: az.id, essayScore: 20, correct: 29 });
    // Fayl asosiy: ustoz ilovada o'zgartirgan kalit tozalanadi, skanerdagi kalit olinadi
    const d = (await req("GET", `/admin/external-tests/${id}`)).json();
    expect(d.keyEdits).toEqual({});
    expect(d.answerKey[0]).toBe("B");
  });

  it("takror yuklangan testni birlashtirish: essalar asosiy testga ko'chadi, takrori korzinkaga; harfsiz eski testda kalit tahrirlanmaydi", async () => {
    const main = await upload(
      "E2EKEYM_2026-12-13.csv",
      scanner(
        [
          ["Aziza", AZIZA],
          ["Bobur", BOBUR],
        ],
        { 1: "B" },
      ),
    );
    const dup = await upload(
      "E2EKEYM2_2026-12-13.csv",
      scanner([
        ["Aziza", AZIZA],
        ["Bobur", BOBUR],
      ]),
    );
    const m = await rows(main.id);
    const s = await rows(dup.id);
    await req("POST", `/admin/external-tests/${main.id}/essays`, { items: [{ resultId: pick(m, "Aziza").id, score: 10 }] });
    await req("POST", `/admin/external-tests/${dup.id}/essays`, {
      items: [
        { resultId: pick(s, "Aziza").id, score: 12 },
        { resultId: pick(s, "Bobur").id, score: 15 },
      ],
    });
    const res = (await req("POST", `/admin/external-tests/${main.id}/merge`, { sourceId: dup.id })).json();
    expect(res).toEqual({ moved: 1, conflicts: 1, unmatched: 0 });
    const after = await rows(main.id);
    expect(pick(after, "Bobur")).toMatchObject({ essayScore: 15, testScore: pick(m, "Bobur").testScore });
    expect(pick(after, "Aziza")).toMatchObject({ essayScore: 10 });
    expect(await prisma.externalTest.findUnique({ where: { id: dup.id } })).toBeNull();
    expect(await prisma.trashItem.count({ where: { entityId: dup.id } })).toBe(1);

    // Bu funksiyadan oldin yuklangan test: harflar yo'q, tushunarli sabab bilan rad
    await prisma.externalTest.update({ where: { id: main.id }, data: { answerKey: [], code: "E2EKEYOLD" } });
    const old = await req("PATCH", `/admin/external-tests/${main.id}/key`, { changes: [{ q: 1, key: "A" }] });
    expect(old.statusCode).toBe(400);
    expect(old.json().message).toContain("Qayta yuklash");
  });
});
