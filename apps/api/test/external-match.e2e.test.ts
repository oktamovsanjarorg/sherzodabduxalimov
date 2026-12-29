import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { OWNER, createApp, login } from "./helpers";

const prisma = new PrismaClient();
const T = "E2EMoslik";
const TG = { owner: 910008001, a: 910008002, b: 910008003, c: 910008004, d: 910008005 };
type Who = "a" | "b" | "c" | "d";
type Row = { id: string; name: string; student: { id: string } | null; essayScore: number | null; correct: number };

async function cleanup() {
  await prisma.externalTest.deleteMany({ where: { code: { startsWith: T } } });
  await prisma.user.deleteMany({ where: { telegramId: { in: Object.values(TG).map(BigInt) } } });
}

/** Skaner fayli: 49 savol, hammasining kaliti A */
function scanner(rows: [string, string][], sert = true) {
  const head = ["Экзамен", "Имя", ...(sert ? ["Sertifikat -1-32"] : [])];
  for (let q = 1; q <= 49; q++) head.push(`Q ${q} Options`, `Q ${q} Key`, `Q ${q} Marks`);
  const line = ([name, picks]: [string, string]) => [T, name, ...(sert ? ["0"] : []), ...[...picks].flatMap((p) => [p, "A", p === "A" ? "1" : "0"])].join(",");
  return [head.join(","), ...rows.map(line)].join("\n");
}
const P30 = "A".repeat(30) + "B".repeat(19);
const P10 = "A".repeat(10) + "B".repeat(39);

describe("Sinov fayli: natija to'g'ri o'quvchiga bog'lanadi, esse balli yo'qolmaydi (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  const st = {} as Record<Who, { userId: string; sid: string }>;
  const req = (method: "GET" | "POST" | "PATCH", url: string, payload?: object) => app.inject({ method, url: `/api${url}`, headers: H, payload });
  const rows = async (id: string) => (await req("GET", `/admin/external-tests/${id}`)).json().rows as Row[];
  const row = async (id: string, name: string) => (await rows(id)).find((r) => r.name === name)!;
  const load = (n: string, content: string, targetId?: string) =>
    req("POST", "/admin/external-tests/csv/import", { fileName: `${T}${n}_2026-12-13.csv`, title: null, content, targetId });
  const upload = async (n: string, content: string) => {
    const r = await load(n, content);
    expect(r.statusCode, r.body).toBe(200);
    return r.json().id as string;
  };
  const name = (k: Who, firstName: string, lastName: string) => prisma.user.update({ where: { id: st[k].userId }, data: { firstName, lastName } });

  beforeAll(async () => {
    await cleanup();
    app = await createApp();
    H = (await login(app, TG.owner, "Ega", OWNER)).headers;
    for (const k of ["a", "b", "c", "d"] as const) {
      const { userId } = await login(app, TG[k], `Vaqtincha${k}`);
      st[k] = { userId, sid: (await prisma.studentProfile.findUniqueOrThrow({ where: { userId } })).id };
    }
    await name("a", "Zilola", "Moslikova");
    await name("b", "Sardorbek", "Sinovqulov");
    await name("c", "Charos", "Birinchiqulova");
    await name("d", "Durdona", "Ikkinchiqulova");
  });
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
    await app?.close();
  });

  it("ismi bir xil ikki o'quvchi: taxmin qilinmaydi, ustoz tanlaydi", async () => {
    await name("d", "Zilola", "Moslikova");
    const id = await upload("adash", scanner([["Moslikova Zilola", P30]]));
    expect((await rows(id))[0]!.student).toBeNull();
    // Faqat bittasi guruhda (ikkinchisi odatda o'sha odamning boshqa hisobi): guruhdagisi olinadi, ustozga ortiqcha ish yo'q
    const group = await prisma.group.create({ data: { name: T } });
    await prisma.studentProfile.update({ where: { id: st.d.sid }, data: { groupId: group.id } });
    const second = await upload("adash2", scanner([["Moslikova Zilola", P30]]));
    expect((await rows(second))[0]!.student?.id).toBe(st.d.sid);
    await prisma.group.delete({ where: { id: group.id } });
    await name("d", "Durdona", "Ikkinchiqulova");
  });

  it("fayldagi ikki odam bitta o'quvchiga bog'lanmaydi: aniqrog'i olinadi", async () => {
    const id = await upload(
      "ikki",
      scanner([
        ["Sinovqulov Sardorbek", P30],
        ["Sinovqulov Sardor", P10],
      ]),
    );
    expect((await rows(id)).filter((r) => r.student?.id === st.b.sid).map((r) => r.correct)).toEqual([30]);
  });

  it("ballsiz fayl qayta yuklansa rad etiladi: kiritilgan esse ballari joyida qoladi", async () => {
    const id = await upload("esse", scanner([["Zilola Moslikova", P30]]));
    await req("POST", `/admin/external-tests/${id}/essays`, { items: [{ resultId: (await rows(id))[0]!.id, score: 20 }] });
    const r = await load("boshqa", scanner([["Zilola Moslikova", P30]], false), id);
    expect(r.statusCode).toBe(400);
    expect(r.json().message).toContain("1 ta esse balli");
    expect((await rows(id))[0]!.essayScore).toBe(20);
    await upload("esse", scanner([["Zilola Moslikova", P10]]));
    expect((await rows(id))[0]).toMatchObject({ essayScore: 20, correct: 10 });
  });

  it("natija boshqa o'quvchiga qayta bog'lansa, to'g'ri o'quvchiga ham xabar boradi", async () => {
    const id = await upload("qayta", scanner([["Charos Birinchiqulova", P30]]));
    await req("POST", `/admin/external-tests/${id}/notify`, { part: "TEST" });
    const [r] = await rows(id);
    expect(r!.student?.id).toBe(st.c.sid);
    await req("PATCH", `/admin/external-tests/${id}/results/${r!.id}`, { studentId: st.d.sid });
    expect((await req("POST", `/admin/external-tests/${id}/notify`, { part: "TEST" })).json().students).toBe(1);
  });

  it("o'quvchi ismi o'zgargach fayl qayta yuklansa, natijasi undan uzilmaydi", async () => {
    const file = scanner([["Durdona Ikkinchiqulova", P30]]);
    const id = await upload("ism", file);
    await name("d", "Dudu", "D");
    await upload("ism", file);
    expect((await rows(id))[0]!.student?.id).toBe(st.d.sid);
    await name("d", "Durdona", "Ikkinchiqulova");
  });

  it("ikki sinov birlashganda bir o'quvchining ikkinchi qatori esse ballini bosib ketmaydi", async () => {
    const a = await upload("asosiy", scanner([["Zilola Moslikova", P30]]));
    const b = await upload(
      "takror",
      scanner([
        ["Zilola Moslikova", P30],
        ["Boshqa Yozilgan", P10],
      ]),
    );
    const other = await row(b, "Boshqa Yozilgan");
    await req("PATCH", `/admin/external-tests/${b}/results/${other.id}`, { studentId: st.a.sid });
    await req("POST", `/admin/external-tests/${b}/essays`, {
      items: [
        { resultId: (await row(b, "Zilola Moslikova")).id, score: 20 },
        { resultId: other.id, score: 5 },
      ],
    });
    expect((await req("POST", `/admin/external-tests/${a}/merge`, { sourceId: b })).statusCode).toBe(200);
    expect((await row(a, "Zilola Moslikova")).essayScore).toBe(20);
  });
});
