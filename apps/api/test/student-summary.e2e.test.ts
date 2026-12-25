import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { postJson } from "../src/ai/http";
import { OWNER, createApp, login, parentTgId } from "./helpers";

// Haqiqiy AI chaqirilmaydi: tarmoqqa chiqadigan yagona joy (postJson) almashtiriladi va unga nima berilgani tekshiriladi
vi.mock("../src/ai/http", async (orig) => ({ ...(await orig<typeof import("../src/ai/http")>()), postJson: vi.fn(), sleep: async () => {} }));
const post = vi.mocked(postJson);

const prisma = new PrismaClient();
const TG = { owner: 900002501, assistant: 900002502, student: 900002503, fresh: 900002504 };
const TAG = "E2E-xulosa";
const CODE = "E2EXULOSA";
const DAY = 86_400_000;
const PRIVATE = {
  first: "Shohruhbek",
  last: "Qoʻldoshaliyev",
  username: "shohruh_maxfiy",
  phone: "+998900001711",
  school: "77-maktab, 11-sinf",
  address: "Bogʻishamol 12",
  note: "Dadasi chet elda",
  parentName: "Gulbahoroy",
  parentPhone: "+998900002822",
  essayTopic: "Buvimning hovlisi haqida",
  essayText: "Bizning hovlimizda katta oʻrik bor edi",
  essayFeedback: "Hovli tasviri yaxshi chiqqan",
  payment: "417000",
};

async function cleanup() {
  await prisma.user.deleteMany({ where: { telegramId: { in: [...Object.values(TG).map(BigInt), ...Object.values(TG).map(parentTgId)] } } });
  await prisma.group.deleteMany({ where: { name: { startsWith: TAG } } });
  await prisma.externalTest.deleteMany({ where: { code: { startsWith: CODE } } });
}

const reply = (holat: string, qadam = "Leksikadan boshlang.") => ({
  status: 200,
  json: { status: "completed", output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify({ holat, qadam }) }] }] },
});

describe("AI xulosasi (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  let A: Record<string, string>;
  let S: Record<string, string>;
  let id = "";
  let freshId = "";
  let userId = "";
  const get = (sid = id, headers = H) => app.inject({ method: "GET", url: `/api/admin/students/${sid}/summary`, headers });
  const ask = (sid = id, headers = H) => app.inject({ method: "POST", url: `/api/admin/students/${sid}/summary`, headers });

  async function addSinov(n: number, daysAgo: number, percent: number, answers: string) {
    await prisma.externalTest.create({
      data: {
        source: "CSV",
        code: `${CODE}_${n}`,
        title: `${PRIVATE.first} sinovi ${n}`,
        questionCount: 6,
        takenAt: new Date(Date.now() - daysAgo * DAY),
        sections: [
          { title: "Leksika", fromQ: 1, toQ: 3 },
          { title: `${PRIVATE.last} boʻlimi`, fromQ: 4, toQ: 6 },
        ],
        results: {
          create: {
            key: `name:${n}`,
            name: `${PRIVATE.first} ${PRIVATE.last}`,
            studentId: id,
            correct: 3,
            wrong: 3,
            blank: 0,
            score: 3,
            maxScore: 6,
            percent,
            scaledScore: percent,
            answers,
          },
        },
      },
    });
  }

  beforeAll(async () => {
    await cleanup();
    app = await createApp([], { env: { AI_PROVIDER: "deepseek", OPENAI_API_KEY: "sk-test", OPENAI_MODEL: "gpt-asosiy", OPENAI_REVIEW_MODEL: "gpt-taqriz" } });
    H = (await login(app, TG.owner, "Ega", OWNER)).headers;
    await login(app, TG.assistant, "Yordamchi");
    await prisma.user.update({ where: { telegramId: BigInt(TG.assistant) }, data: { role: "ASSISTANT", permissions: ["CONTENT"] } });
    A = (await login(app, TG.assistant, "Yordamchi")).headers;
    const st = await login(app, TG.student, PRIVATE.first);
    S = st.headers;
    userId = st.userId;
    const fresh = await login(app, TG.fresh, "Yangi");
    freshId = (await prisma.studentProfile.findUniqueOrThrow({ where: { userId: fresh.userId } })).id;

    const group = await prisma.group.create({ data: { name: `${TAG} guruh`, monthlyFeeUzs: Number(PRIVATE.payment) } });
    const sp = await prisma.studentProfile.update({
      where: { userId },
      data: {
        group: { connect: { id: group.id } },
        school: PRIVATE.school,
        address: PRIVATE.address,
        note: PRIVATE.note,
        contacts: { create: { relation: "Onasi", name: PRIVATE.parentName, phone: PRIVATE.parentPhone } },
        user: {
          update: { firstName: PRIVATE.first, lastName: PRIVATE.last, username: PRIVATE.username, phone: PRIVATE.phone, lastAppAt: new Date(Date.now() - DAY) },
        },
      },
    });
    id = sp.id;
    await prisma.offlinePayment.updateMany({ where: { studentId: id }, data: { amountUzs: Number(PRIVATE.payment) } });
    await prisma.essay.create({
      data: {
        userId,
        prompt: PRIVATE.essayTopic,
        text: PRIVATE.essayText,
        status: "REVIEWED",
        reviews: {
          create: {
            source: "TEACHER",
            totalScore: 13.5,
            criteria: [{ key: "style", label: "Publitsistik uslub", score: 0.5, max: 2, comment: PRIVATE.essayFeedback }],
            mistakes: [{ wrong: PRIVATE.essayText, right: "tuzatilgan", note: PRIVATE.essayFeedback, type: "spelling" }],
            feedback: PRIVATE.essayFeedback,
          },
        },
      },
    });
    await addSinov(1, 20, 83, "cccccw");
    await addSinov(2, 5, 50, "wwwccc");
  });
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
    await app?.close();
  });
  beforeEach(() => {
    post.mockReset();
  });

  it("karta ochilganda AI chaqirilmaydi; ruxsatsiz xodim, oʻquvchi va begona ID kira olmaydi", async () => {
    expect((await get()).json()).toEqual({ summary: null, enough: true, outdated: false });
    expect((await get(id, A)).statusCode).toBe(403);
    expect((await ask(id, A)).statusCode).toBe(403);
    expect((await ask(id, S)).statusCode).toBe(403);
    expect((await ask("yoq")).statusCode).toBe(404);
    expect(post).not.toHaveBeenCalled();
  });

  it("natija kam: AI chaqirilmaydi", async () => {
    expect((await ask(freshId)).json()).toEqual({ summary: null, enough: false, outdated: false, unchanged: true });
    expect(post).not.toHaveBeenCalled();
  });

  it("AI ishlamasa tushunarli xabar, hech narsa saqlanmaydi, keyin qayta urinish mumkin", async () => {
    post.mockResolvedValue({ status: 500, json: { error: { message: "server" } } });
    const r = await ask();
    expect(r.statusCode).toBe(503);
    expect(r.json().message).toBe("AI hozir javob bermadi. Birozdan keyin qayta urinib koʻring.");
    expect(await prisma.studentSummary.count({ where: { studentId: id } })).toBe(0);
  });

  it("ikki marta bosilsa ham bitta soʻrov ketadi va xulosa saqlanadi", async () => {
    post.mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 150));
      return reply("Natijasi tushgan: oldin 83% edi, oxirgi sinovda 50%.");
    });
    const [a, b] = await Promise.all([ask(), ask()]);
    expect(post).toHaveBeenCalledTimes(1);
    expect(a.json()).toEqual(b.json());
    expect(a.json()).toMatchObject({
      summary: { lines: ["Natijasi tushgan: oldin 83% edi, oxirgi sinovda 50%.", "Leksikadan boshlang."] },
      enough: true,
      outdated: false,
      unchanged: false,
    });
    expect((await get()).json().summary).toEqual(a.json().summary);
  });

  it("AI ga shaxsiy maʼlumot, toʻlov va esse matni yuborilmaydi; ball va mezonlar yuboriladi", async () => {
    await prisma.studentSummary.deleteMany({ where: { studentId: id } });
    post.mockResolvedValue(reply("Oxirgi sinovda 50%."));
    expect((await ask()).statusCode).toBe(200);
    const [host, , , body] = post.mock.calls[0]!;
    expect(host).toBe("api.openai.com");
    const sent = JSON.stringify(body);
    expect(body).toMatchObject({ model: "gpt-taqriz", store: false });
    const digits = sent.replace(/[\s()-]/g, "");
    for (const [name, v] of Object.entries(PRIVATE)) {
      expect(sent.toLowerCase(), name).not.toContain(v.toLowerCase());
      if (name.toLowerCase().includes("phone")) expect(digits, name).not.toContain(v.slice(-9));
    }
    for (const w of [id, userId, String(TG.student), TAG, "77-maktab", "telegram", "qarz", "toʻlov", "Hovli"])
      expect(sent.toLowerCase(), w).not.toContain(w.toLowerCase());
    // Dalillar bor
    const input = (body as { input: { role: string; content: string }[] }).input;
    const facts = JSON.parse(input.find((m) => m.role === "user")!.content);
    expect(facts.sinovlar.yangisidan_eskisiga.map((s: { togri_javob_foizi: number }) => s.togri_javob_foizi)).toEqual([50, 83]);
    expect(facts.zaif_bolimlar).toEqual(
      expect.arrayContaining([
        { nomi: "Leksika", foiz: 0, manba: "oxirgi sinov" },
        { nomi: "Publitsistik uslub", foiz: 25, manba: "esselar" },
      ]),
    );
    expect(facts.esselar).toMatchObject({ yangisidan_eskisiga: [{ ball: "13,5" }], eng_kop_xato_turi: expect.any(String) });
  });

  it("yangi natija boʻlmasa qayta soʻralmaydi; yangi natija kelsa eskirgani koʻrinadi va soʻraladi", async () => {
    // Ilovaga kirgani yoki telefoni o'zgargani yangi natija emas
    await prisma.user.update({ where: { id: userId }, data: { lastAppAt: new Date(), phone: "+998900000000" } });
    expect((await get()).json()).toMatchObject({ outdated: false, summary: { lines: ["Oxirgi sinovda 50%.", "Leksikadan boshlang."] } });
    const same = (await ask()).json();
    expect(same.unchanged).toBe(true);
    expect(post).not.toHaveBeenCalled();

    await addSinov(3, 1, 33, "wwwwwc");
    expect((await get()).json()).toMatchObject({ outdated: true, summary: same.summary });
    post.mockResolvedValue(reply("Oxirgi sinovda 33%."));
    expect((await ask()).json()).toMatchObject({ unchanged: false, outdated: false, summary: { lines: ["Oxirgi sinovda 33%.", "Leksikadan boshlang."] } });
    expect(post).toHaveBeenCalledTimes(1);
  });

  it("karta: qarz summasi va muddati faqat toʻlov huquqi borlarga", async () => {
    const detail = async (headers: Record<string, string>) => (await app.inject({ method: "GET", url: `/api/admin/students/${id}`, headers })).json();
    expect((await detail(H)).billing.debt).toBeNull();
    const ymd = (n: number) => new Date(`${new Date(Date.now() + 5 * 3600_000 - n * DAY).toISOString().slice(0, 10)}T00:00:00Z`);
    await prisma.offlinePayment.updateMany({ where: { studentId: id }, data: { periodStart: ymd(45), periodEnd: ymd(15) } });
    expect((await detail(H)).billing.debt).toMatchObject({ state: "DEBTOR", amountUzs: 417000, coveredUntil: ymd(15).toISOString().slice(0, 10) });
    await prisma.offlinePayment.updateMany({ where: { studentId: id }, data: { periodStart: ymd(33), periodEnd: ymd(3) } });
    expect((await detail(H)).billing.debt).toMatchObject({ state: "DUE", amountUzs: 417000 });
    await prisma.studentProfile.update({ where: { id }, data: { feeUzs: 0 } });
    expect((await detail(H)).billing.debt).toBeNull();
    await prisma.user.update({ where: { telegramId: BigInt(TG.assistant) }, data: { permissions: ["STUDENTS"] } });
    expect((await detail(A)).billing).toBeNull();
    expect((await get(id, A)).statusCode).toBe(200);
  });
});
