import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { OWNER, createApp, login } from "./helpers";

const prisma = new PrismaClient();
const T = "E2EQaytaYuklash";
const TG = { owner: 910018001, a: 910018002, b: 910018003, c: 910018004, d: 910018005 };
const MEDIA = process.env.E2E_MEDIA_DIR ?? "/tmp/onatili-e2e-media";
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(300, 7)]);
type Who = "a" | "b" | "c" | "d";
type Row = {
  id: string;
  name: string;
  student: { id: string } | null;
  essayScore: number | null;
  correct: number;
  testScore: number;
  scaledScore: number;
};

async function cleanup() {
  await prisma.externalTest.deleteMany({ where: { code: { startsWith: T } } });
  await prisma.user.deleteMany({ where: { telegramId: { in: Object.values(TG).map(BigInt) } } });
}

function scanner(rows: [string, string][]) {
  const head = ["Экзамен", "Имя", "Sertifikat -1-32"];
  for (let q = 1; q <= 49; q++) head.push(`Q ${q} Options`, `Q ${q} Key`, `Q ${q} Marks`);
  const line = ([name, picks]: [string, string]) => [T, name, "0", ...[...picks].flatMap((p) => [p, "A", p === "A" ? "1" : "0"])].join(",");
  return [head.join(","), ...rows.map(line)].join("\n");
}
const P40 = "A".repeat(40) + "B".repeat(9);
const P30 = "A".repeat(30) + "B".repeat(19);
const P10 = "A".repeat(10) + "B".repeat(39);

/** 1.01.2027 tekshiruvi: qayta yuklash, birlashtirish va kalit tuzatishda esse balli va bog'lanish yo'qolmaydi */
describe("offline sinov: natija egasida qoladi (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  const st = {} as Record<Who, { userId: string; sid: string }>;
  const req = (method: "GET" | "POST" | "PATCH" | "DELETE", url: string, payload?: object) => app.inject({ method, url: `/api${url}`, headers: H, payload });
  const rows = async (id: string) => (await req("GET", `/admin/external-tests/${id}`)).json().rows as Row[];
  const load = (n: string, content: string, targetId?: string) =>
    req("POST", "/admin/external-tests/csv/import", { fileName: `${T}${n}_2026-12-13.csv`, title: null, content, targetId });
  const upload = async (n: string, content: string) => {
    const r = await load(n, content);
    expect(r.statusCode, r.body).toBe(200);
    return r.json().id as string;
  };
  const name = (k: Who, firstName: string, lastName: string) => prisma.user.update({ where: { id: st[k].userId }, data: { firstName, lastName } });
  const essay = (id: string, resultId: string, score: number | null) => req("POST", `/admin/external-tests/${id}/essays`, { items: [{ resultId, score }] });
  const link = (id: string, rid: string, studentId: string | null) => req("PATCH", `/admin/external-tests/${id}/results/${rid}`, { studentId });

  beforeAll(async () => {
    await cleanup();
    app = await createApp();
    H = (await login(app, TG.owner, "Ega", OWNER)).headers;
    for (const k of ["a", "b", "c", "d"] as const) {
      const { userId } = await login(app, TG[k], `Vaqtincha${k}`);
      st[k] = { userId, sid: (await prisma.studentProfile.findUniqueOrThrow({ where: { userId } })).id };
    }
    await name("a", "Zarnigor", "Yozmaqulova");
    await name("b", "Bekzod", "Tekshirqulov");
    await name("c", "Charos", "Birinchizoda");
    await name("d", "Durdona", "Ikkinchizoda");
  });
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
    await app?.close();
  });

  it("sinov essesidan olib tashlangan varaq fayli diskda qoladi", async () => {
    const id = await upload("varaq", scanner([["Zarnigor Yozmaqulova", P30]]));
    const rid = (await rows(id))[0]!.id;
    await app.inject({ method: "POST", url: `/api/admin/offline-essays/${rid}/pages`, headers: { ...H, "content-type": "image/jpeg" }, payload: JPEG });
    const [rel] = (await prisma.externalEssay.findUniqueOrThrow({ where: { resultId: rid } })).imageUrls;
    expect(existsSync(join(MEDIA, rel!))).toBe(true);
    expect((await req("DELETE", `/admin/offline-essays/${rid}/pages/0`)).statusCode).toBe(200);
    expect(existsSync(join(MEDIA, rel!))).toBe(true);
  });

  it("faylda ikki adash, qayta yuklashda tartibi boshqa: esse balli egasida qoladi", async () => {
    const id = await upload(
      "adash",
      scanner([
        ["Notanish Odamov", P40],
        ["Notanish Odamov", P10],
      ]),
    );
    const strong = (await rows(id)).find((r) => r.correct === 40)!;
    await essay(id, strong.id, 20);
    await upload(
      "adash",
      scanner([
        ["Notanish Odamov", P10],
        ["Notanish Odamov", P40],
      ]),
    );
    expect((await rows(id)).map((r) => [r.correct, r.essayScore]).sort()).toEqual([
      [10, null],
      [40, 20],
    ]);
  });

  it("qo'lda bog'langan o'quvchining ismi skanerda to'g'rilanib qayta yuklansa, bitta qatori va essesi qoladi", async () => {
    const id = await upload("tuzatish", scanner([["Xatoyozilgan", P30]]));
    const rid = (await rows(id))[0]!.id;
    await link(id, rid, st.b.sid);
    await essay(id, rid, 18);
    await upload("tuzatish", scanner([["Bekzod Tekshirqulov", P40]]));
    expect((await rows(id)).map((r) => [r.student?.id ?? null, r.correct, r.essayScore])).toEqual([[st.b.sid, 40, 18]]);
  });

  it("qayta yuklashda natija avtomatik boshqa o'quvchiga o'tsa, unga ham xabar boradi", async () => {
    const file = scanner([["Charos Birinchizoda", P30]]);
    const id = await upload("almash", file);
    await req("POST", `/admin/external-tests/${id}/notify`, { part: "TEST" });
    await name("c", "Umuman", "Boshqa");
    await name("d", "Charos", "Birinchizoda");
    await upload("almash", file);
    expect((await rows(id))[0]!.student?.id).toBe(st.d.sid);
    const sent = (await req("POST", `/admin/external-tests/${id}/notify`, { part: "TEST" })).json();
    await name("c", "Charos", "Birinchizoda");
    await name("d", "Durdona", "Ikkinchizoda");
    expect(sent.students).toBe(1);
  });

  it("kalit tuzatilayotganda esse balli kiritilsa: umumiy ball test va esseniki bilan mos", async () => {
    const id = await upload(
      "poyga",
      scanner([
        ["Charos Birinchizoda", P30],
        ["Durdona Ikkinchizoda", P10],
      ]),
    );
    const r0 = (await rows(id))[0]!;
    const bad: unknown[] = [];
    for (let i = 0; i < 12; i++) {
      const score = 10 + (i % 2) * 10;
      await Promise.all([
        req("PATCH", `/admin/external-tests/${id}/key`, { changes: [{ q: 1 + i, key: "B" }] }),
        new Promise((ok) => setTimeout(ok, i)).then(() => essay(id, r0.id, score)),
      ]);
      const r = (await rows(id)).find((x) => x.id === r0.id)!;
      const want = Math.round(((r.testScore + 27 + 2 * (r.essayScore ?? 0)) / 2) * 100) / 100;
      if (r.scaledScore !== want || r.essayScore !== score) bad.push([i, r.testScore, r.essayScore, r.scaledScore, want]);
    }
    expect(bad).toEqual([]);
  });

  it("birlashtirilgan takror sinov Korzinkadan qaytarilsa, umumiy balli o'z essesiga mos", async () => {
    const a = await upload("asos", scanner([["Charos Birinchizoda", P30]]));
    const b = await upload("takror", scanner([["Charos Birinchizoda", P30]]));
    await essay(b, (await rows(b))[0]!.id, 20);
    await req("POST", `/admin/external-tests/${a}/merge`, { sourceId: b });
    const item = await prisma.trashItem.findFirstOrThrow({ where: { entityId: b } });
    expect((await req("POST", `/admin/trash/${item.id}/restore`)).statusCode).toBe(200);
    const r = (await rows(b))[0]!;
    expect([r.essayScore, r.scaledScore]).toEqual([null, r.testScore]);
  });

  it("bitta fayl bir vaqtda ikki-uch marta yuborilsa: hammasi oʻtadi, sinov va natija bittadan", async () => {
    const file = scanner([
      ["Zarina Poyga", P40],
      ["Umid Poyga", P30],
    ]);
    const res = await Promise.all([1, 2, 3].map(() => load("birvaqtda", file)));
    expect(res.map((r) => r.statusCode)).toEqual([200, 200, 200]);
    expect(new Set(res.map((r) => r.json().id)).size).toBe(1);
    expect((await rows(res[0]?.json().id)).map((r) => r.name).sort()).toEqual(["Umid Poyga", "Zarina Poyga"]);
  });
});
