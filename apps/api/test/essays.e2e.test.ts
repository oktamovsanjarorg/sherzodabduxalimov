import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { ESSAY_AI_PAUSED, ESSAY_RUBRIC } from "@onatili/shared";
import { Queue } from "bullmq";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { normalize } from "../src/ai/deepseek";
import { ESSAY_AI_QUEUE } from "../src/ai/queue";
import { NO_ESSAY_ERROR, gradeEssayJob, markEssayFailed } from "../src/essays/ai-runner";
import { redisConnection } from "../src/media/queue";
import { NOTIFY_QUEUE, type NotifyJob } from "../src/notify/notify.service";
import { OWNER, createApp, login } from "./helpers";

const prisma = new PrismaClient();
const TG = { owner: 900000901, student: 900000902, other: 900000903 };
const conn = () => redisConnection(process.env.REDIS_URL ?? "redis://localhost:6381");
const notifyQ = new Queue<NotifyJob>(NOTIFY_QUEUE, { prefix: "onatili-e2e", connection: conn() });
const aiQ = new Queue(ESSAY_AI_QUEUE, { prefix: "onatili-e2e", connection: conn() });
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(300, 7)]);
// Mezon: 100 so'zdan kam esse tekshirilmaydi (2 ball), shuning uchun 120 so'z
const TEXT = "Kitob insonning eng yaqin do'sti hisoblanadi. ".repeat(20);

async function cleanup() {
  await prisma.user.deleteMany({ where: { telegramId: { in: Object.values(TG).map(BigInt) } } });
}

describe("Esse: AI (bepul) va ustoz (pullik, qo'lyozma) (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  let S: Record<string, string>;
  let saved: { card: unknown; essay: unknown } = { card: null, essay: null };
  const req = (method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", url: string, payload?: object, headers = H) =>
    app.inject({ method, url: `/api${url}`, headers, payload });
  const img = (url: string, headers = S) =>
    app.inject({ method: "POST", url: `/api${url}`, headers: { ...headers, "content-type": "image/jpeg" }, payload: JPEG });

  beforeAll(async () => {
    const [c, e] = await Promise.all(["billing", "essay"].map((key) => prisma.appSetting.findUnique({ where: { key } })));
    saved = { card: c?.value ?? null, essay: e?.value ?? null };
    await cleanup();
    await notifyQ.obliterate({ force: true });
    await aiQ.obliterate({ force: true });
    // Qo'lyozma oqimi yoqilgan bo'lsin (Gemini chaqirilmaydi: o'qish funksiyasi testda soxta)
    process.env.GEMINI_API_KEY ||= "test-gemini-key";
    app = await createApp();
    H = (await login(app, TG.owner, "Ega", OWNER)).headers;
    S = (await login(app, TG.student, "Madina")).headers;
  });
  afterAll(async () => {
    await cleanup();
    for (const [key, value] of [
      ["billing", saved.card],
      ["essay", saved.essay],
    ] as const) {
      if (value) await prisma.appSetting.update({ where: { key }, data: { value: value as object } });
      else await prisma.appSetting.deleteMany({ where: { key } });
    }
    await notifyQ.close();
    await aiQ.close();
    await prisma.$disconnect();
    await app?.close();
  });

  it("AI: matn bilan yuboriladi, navbatga tushadi; natija saqlanadi; kuniga 2 ta", async () => {
    const cfg = (await req("GET", "/essays/config", undefined, S)).json();
    expect(cfg).toMatchObject({ aiDailyLimit: 2, aiUsedToday: 0 });
    if (!cfg.aiEnabled) return; // DeepSeek kaliti yo'q muhit (CI): AI qismi o'tkazib yuboriladi

    expect((await req("POST", "/essays", { mode: "AI", prompt: "Kitob", text: "juda qisqa" }, S)).statusCode).toBe(400);
    const e = (await req("POST", "/essays", { mode: "AI", prompt: "Kitob - bilim manbai", text: TEXT }, S)).json();
    expect(e).toMatchObject({ status: "AI_CHECKING", mode: "AI" });
    expect(await aiQ.getJob(e.id)).toBeTruthy();

    // Worker o'rnida: soxta AI javobi (ball maksimumdan oshsa qisqaradi, bir xil "xato"lar tashlanadi)
    const fake = normalize({
      special: null,
      criteria: [
        { key: "style", score: 9, comment: "Mos" },
        { key: "spelling", score: 1.3, comment: null },
      ],
      feedback: "Yaxshi",
      mistakes: [
        { wrong: "dust", right: "do'st", note: null },
        { wrong: "kitob", right: "Kitob", note: null },
      ],
    });
    const sent: string[] = [];
    const total = await gradeEssayJob(
      prisma,
      e.id,
      async () => fake,
      async (_c, t) => void sent.push(t),
      undefined,
    );
    expect(total).toBe(2 + 1.5);
    const d = (await req("GET", `/essays/${e.id}`, undefined, S)).json();
    expect(d.status).toBe("AI_CHECKED");
    expect(d.reviews[0]).toMatchObject({ source: "AI", totalScore: 3.5, maxScore: 24, feedback: "Yaxshi" });
    expect(d.reviews[0].mistakes).toEqual([{ wrong: "dust", right: "do'st", note: null, type: "other" }]);
    expect(sent[0]).toContain("3,5 / 24");
    expect(d.reviews[0].criteria).toHaveLength(12);

    // Muvaffaqiyatsiz bo'lsa limitga hisoblanmaydi va qayta urinish mumkin
    const f = (await req("POST", "/essays", { mode: "AI", prompt: "Ikkinchi", text: TEXT }, S)).json();
    await markEssayFailed(prisma, f.id, "timeout");
    // Texnik sabab bazada qoladi (xodim ko'radi), o'quvchiga esa umumiy xabar
    expect((await prisma.essay.findUniqueOrThrow({ where: { id: f.id } })).aiError).toBe("timeout");
    expect((await req("GET", `/essays/${f.id}`, undefined, S)).json().error).not.toContain("timeout");
    expect((await req("GET", "/essays/config", undefined, S)).json().aiUsedToday).toBe(1);
    expect((await req("POST", `/essays/${f.id}/retry`, undefined, S)).json().status).toBe("AI_CHECKING");

    expect((await req("POST", "/essays", { mode: "AI", prompt: "Uchinchi", text: TEXT }, S)).statusCode).toBe(409); // 2 ta ishlatildi
    // Eski muvaffaqiyatsiz esse orqali limitni chetlab o'tib bo'lmaydi
    const old = await prisma.essay.create({
      data: {
        userId: (await prisma.user.findUniqueOrThrow({ where: { telegramId: BigInt(TG.student) } })).id,
        mode: "AI",
        prompt: "Kechagi",
        text: TEXT,
        status: "AI_FAILED",
        createdAt: new Date(Date.now() - 2 * 86_400_000),
      },
    });
    expect((await req("POST", `/essays/${old.id}/retry`, undefined, S)).statusCode).toBe(409);
    await prisma.essay.delete({ where: { id: old.id } });
    // AI hisobi to'xtagan esse: o'quvchi sababini ko'radi, qayta yubora olmaydi (hisob tiklangach o'zi tekshiriladi)
    await prisma.essay.update({ where: { id: f.id }, data: { status: "AI_FAILED", error: ESSAY_AI_PAUSED, aiError: "[hisob] DeepSeek 402" } });
    expect((await req("GET", `/essays/${f.id}`, undefined, S)).json()).toMatchObject({ status: "AI_FAILED", error: ESSAY_AI_PAUSED });
    const blocked = await req("POST", `/essays/${f.id}/retry`, undefined, S);
    expect(blocked.statusCode).toBe(409);
    expect(blocked.json().message).toBe(ESSAY_AI_PAUSED);
    await prisma.essay.update({ where: { id: f.id }, data: { status: "AI_CHECKING", error: null, aiError: null } });
    expect((await req("GET", "/essays", undefined, S)).json()).toHaveLength(2);
  });

  it("AI qo'lyozma: varoq rasmlari -> o'qiladi (xatolari bilan) -> baholanadi; rasmda esse bo'lmasa xabar", async () => {
    const cfg = (await req("GET", "/essays/config", undefined, S)).json();
    if (!cfg.aiEnabled) return;
    expect(cfg.aiPhotoEnabled).toBe(true);
    // Oldingi testda 2 ta limit ishlatildi: bugungilarni "kecha"ga suramiz
    await prisma.essay.updateMany({ where: { user: { telegramId: BigInt(TG.student) } }, data: { createdAt: new Date(Date.now() - 2 * 86_400_000) } });

    const e = (await req("POST", "/essays", { mode: "AI", prompt: "Ona tilim — faxrim" }, S)).json();
    expect(e).toMatchObject({ status: "DRAFT", mode: "AI", pages: 0 });
    await img(`/essays/${e.id}/pages`);
    await img(`/essays/${e.id}/pages`);
    expect((await req("POST", `/essays/${e.id}/finish`, undefined, S)).json().status).toBe("AI_CHECKING");
    expect((await req("GET", "/essays/config", undefined, S)).json().aiUsedToday).toBe(1);

    const readPaths: string[][] = [];
    const handwrittenFlags: boolean[] = [];
    const read = async (p: string[]) => (readPaths.push(p), "Ona tilim mening faxrim. Men uni sevaman va [?] asrayman. ".repeat(12));
    const grade = async (_t: string, _x: string, hw: boolean) => (
      handwrittenFlags.push(hw),
      normalize({ special: null, criteria: [{ key: "views", score: 1.5, comment: null }], feedback: "", mistakes: [] })
    );
    const locate = async () => [{ i: 0, page: 1, box: [100, 200, 150, 400] as [number, number, number, number] }];
    const grade2 = async (_t: string, _x: string, hw: boolean) => (
      handwrittenFlags.push(hw),
      normalize({
        special: null,
        criteria: [{ key: "views", score: 1.5, comment: null }],
        feedback: "",
        mistakes: [{ wrong: "asrayman", right: "asrayman.", type: "punctuation", note: null }],
      })
    );
    expect(await gradeEssayJob(prisma, e.id, grade2, async () => {}, undefined, read, locate)).toBe(1.5);
    expect(readPaths[0]).toHaveLength(2);
    expect(handwrittenFlags).toEqual([true]);
    const d = (await req("GET", `/essays/${e.id}`, undefined, S)).json();
    expect(d).toMatchObject({ status: "AI_CHECKED", pages: 2 });
    expect(d.text).toContain("[?] asrayman"); // o'qilgan matn ko'rinadi
    // AI xatoni 2-varoqda belgiladi (chizgi + yorliq)
    expect(d.reviews[0].annotations.pages[1].marks[0]).toMatchObject({ type: "punctuation", note: "asrayman.", x: 0.2, y: 0.1 });

    // Rasmda esse yo'q
    const n = (await req("POST", "/essays", { mode: "AI", prompt: "Bo'sh varoq" }, S)).json();
    await img(`/essays/${n.id}/pages`);
    await req("POST", `/essays/${n.id}/finish`, undefined, S);
    expect(
      await gradeEssayJob(
        prisma,
        n.id,
        grade,
        async () => {},
        undefined,
        async () => "NO_ESSAY",
      ),
    ).toBeNull();
    const nd = (await req("GET", `/essays/${n.id}`, undefined, S)).json();
    expect(nd).toMatchObject({ status: "AI_FAILED", error: NO_ESSAY_ERROR });
    expect((await req("GET", "/essays/config", undefined, S)).json().aiUsedToday).toBe(1); // hisoblanmadi
  });

  it("ustoz: narx va karta sozlanmaguncha yopiq; rasmlar, to'lov, tasdiq, baholash", async () => {
    await prisma.appSetting.deleteMany({ where: { key: "essay" } });
    expect((await req("POST", "/essays", { mode: "TEACHER", prompt: "Vatan" }, S)).statusCode).toBe(409);
    // Xodim narx kiritilmagan bo'lsa ham sinab ko'ra oladi: to'lovsiz ustoz navbatiga
    expect((await req("GET", "/essays/config")).json().staffPreview).toBe(true);
    const se = (await req("POST", "/essays", { mode: "TEACHER", prompt: "Sinov" })).json();
    await img(`/essays/${se.id}/pages`, H);
    expect((await req("POST", `/essays/${se.id}/finish`)).json().status).toBe("SUBMITTED");
    await prisma.essay.delete({ where: { id: se.id } });
    await req("PUT", "/admin/billing-settings", { number: "8600 1234 5678 9012", holder: "Sherzod Abduxalimov" });
    expect((await req("PUT", "/admin/essay-settings", { priceUzs: 25000 })).statusCode).toBe(200);
    expect((await req("GET", "/essays/config", undefined, S)).json().teacherPriceUzs).toBe(25000);

    const e = (await req("POST", "/essays", { mode: "TEACHER", prompt: "Vatan tuyg'usi" }, S)).json();
    expect(e).toMatchObject({ status: "DRAFT", priceUzs: 25000, pages: 0 });
    expect((await req("POST", `/essays/${e.id}/finish`, undefined, S)).statusCode).toBe(400); // rasm yo'q
    await img(`/essays/${e.id}/pages`);
    expect((await img(`/essays/${e.id}/pages`)).json().pages).toBe(2);
    expect((await req("DELETE", `/essays/${e.id}/pages/1`, undefined, S)).json().pages).toBe(1);

    // Rasmni egasi va xodim ko'radi, begona ko'rmaydi
    expect((await req("GET", `/essays/${e.id}/pages/0`, undefined, S)).rawPayload.equals(JPEG)).toBe(true);
    expect((await req("GET", `/essays/${e.id}/pages/0`)).statusCode).toBe(200);
    const O = (await login(app, TG.other, "Begona")).headers;
    expect((await req("GET", `/essays/${e.id}/pages/0`, undefined, O)).statusCode).toBe(403);
    expect((await req("GET", `/essays/${e.id}`, undefined, O)).statusCode).toBe(404);

    expect((await req("POST", `/essays/${e.id}/finish`, undefined, S)).json().status).toBe("AWAITING_PAYMENT");
    expect((await img(`/essays/${e.id}/pages`)).statusCode).toBe(409); // yuborilgandan keyin qo'shib bo'lmaydi

    // To'lov: chek -> rad -> qayta chek -> tasdiq
    expect((await img(`/billing/payments?essayId=${e.id}`)).statusCode).toBe(201);
    expect((await img(`/billing/payments?essayId=${e.id}`)).statusCode).toBe(409);
    let p = (await req("GET", "/admin/payments?status=PENDING")).json().find((x: { essay: { id: string } | null }) => x.essay?.id === e.id);
    expect(p).toMatchObject({ amountUzs: 25000, plan: null, essay: { prompt: "Vatan tuyg'usi" } });
    await req("POST", `/admin/payments/${p.id}/reject`, { reason: "Summa to'liq emas" });
    expect((await req("GET", `/essays/${e.id}`, undefined, S)).json().payment).toMatchObject({ status: "REJECTED" });
    await img(`/billing/payments?essayId=${e.id}`);
    p = (await req("GET", "/admin/payments?status=PENDING")).json().find((x: { essay: { id: string } | null }) => x.essay?.id === e.id);
    expect((await req("POST", `/admin/payments/${p.id}/approve`)).json()).toEqual({ ok: true, endsAt: null });
    expect((await req("GET", "/me", undefined, S)).json().subscription).toBeNull(); // obuna berilmaydi
    expect((await req("GET", `/essays/${e.id}`, undefined, S)).json().status).toBe("SUBMITTED");

    // Ustoz navbati va baholash
    const q = (await req("GET", "/admin/hw-essays?status=pending")).json();
    expect(q.find((x: { id: string }) => x.id === e.id)).toMatchObject({ pages: 1, student: { name: "Madina" } });
    expect((await req("POST", `/admin/hw-essays/${e.id}/review`, { criteria: [{ key: "style", score: 2 }] }, S)).statusCode).toBe(403);
    // Baholash tugamagan: ustozning qoralama belgilari o'quvchiga chiqmaydi
    const sketch = { pages: [{ strokes: [], marks: [{ x: 0.1, y: 0.1, type: "spelling", note: "qoralama" }] }], text: [] };
    expect((await req("PUT", `/admin/hw-essays/${e.id}/annotations`, sketch)).statusCode).toBe(200);
    expect((await req("GET", `/essays/${e.id}`, undefined, S)).json().annotations).toBeNull();
    const r = (
      await req("POST", `/admin/hw-essays/${e.id}/review`, {
        criteria: [
          { key: "style", score: 2 },
          { key: "evidence", score: 1.5, comment: "Dalillar yaxshi" },
          { key: "spelling", score: 1 },
        ],
        feedback: "Barakalla",
      })
    ).json();
    expect(r).toEqual({ totalScore: 2 + 1.5 + 1 });
    const d = (await req("GET", `/essays/${e.id}`, undefined, S)).json();
    expect(d).toMatchObject({ status: "REVIEWED", score: { total: 4.5, max: 24 } });
    expect(d.reviews.find((x: { source: string }) => x.source === "TEACHER")).toMatchObject({ feedback: "Barakalla", reviewer: "Ega" });
    const texts = (await notifyQ.getJobs(["waiting", "delayed"])).map((j) => j.data.text);
    expect(texts.some((t) => t.includes("ustozga yuborildi"))).toBe(true);
    expect(texts.some((t) => t.includes("Essengiz tekshirildi") && t.includes("4,5 / 24"))).toBe(true);

    // Baholangan esseni o'chirib bo'lmaydi
    expect((await req("DELETE", `/essays/${e.id}`, undefined, S)).statusCode).toBe(409);

    // Varoq ustidagi belgilar: chizgi va xato yorliqlari; o'quvchiga ko'rinadi, soni turlar bo'yicha
    const anno = {
      pages: [
        {
          strokes: [
            {
              tool: "pen",
              width: 0.004,
              points: [
                [0.1, 0.2],
                [0.3, 0.2],
              ],
            },
          ],
          marks: [
            { x: 0.2, y: 0.2, type: "spelling", note: "do'st" },
            { x: 0.5, y: 0.5, type: "punctuation" },
          ],
        },
      ],
      text: [],
    };
    expect((await req("PUT", `/admin/hw-essays/${e.id}/annotations`, anno)).json()).toEqual({ ok: true, counts: { spelling: 1, punctuation: 1 } });
    expect((await req("PUT", `/admin/hw-essays/${e.id}/annotations`, { pages: [anno.pages[0], anno.pages[0]], text: [] })).statusCode).toBe(400); // 1 ta varoq bor
    expect((await req("PUT", `/admin/hw-essays/${e.id}/annotations`, anno, S)).statusCode).toBe(403);
    expect((await req("GET", `/essays/${e.id}`, undefined, S)).json().annotations.pages[0].marks[0]).toMatchObject({ type: "spelling", note: "do'st" });

    // Ustozning ovozli izohi: faqat baholangandan keyin; o'quvchi o'zinikini tinglaydi, begona — yo'q
    const audio = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(4000, 3)]); // webm sarlavhasi + ma'lumot
    const up = (url: string, body: Buffer, type = "audio/webm") =>
      app.inject({ method: "POST", url: `/api${url}`, headers: { ...H, "content-type": type }, payload: body });
    expect((await up(`/admin/hw-essays/${e.id}/voice`, Buffer.alloc(10))).statusCode).toBe(400); // juda qisqa
    expect((await up(`/admin/hw-essays/${e.id}/voice`, audio, "image/png")).json().message).toMatch(/audio/); // rasm emas, audio kerak
    const v = await up(`/admin/hw-essays/${e.id}/voice`, audio);
    expect(v.statusCode).toBe(201);
    expect(v.json()).toMatchObject({ status: "PROCESSING" });
    const vid = v.json().id;
    expect((await req("GET", `/essays/${e.id}`, undefined, S)).json().voice).toMatchObject({ id: vid, status: "PROCESSING" });
    expect((await req("GET", `/voice/${vid}`, undefined, S)).rawPayload.equals(audio)).toBe(true); // o'girilguncha asl yozuv
    expect((await req("GET", `/voice/${vid}`, undefined, O)).statusCode).toBe(403);
    // Qayta yozilsa eskisi almashtiriladi
    const v2 = (await up(`/admin/hw-essays/${e.id}/voice`, audio)).json();
    expect(v2.id).not.toBe(vid);
    expect(await prisma.voiceNote.count({ where: { essayId: e.id } })).toBe(1);
    expect((await req("GET", `/voice/${vid}`, undefined, S)).statusCode).toBe(404);
  });

  it("AI esseni ustoz ham baholaydi: ustoz bahosi asosiy bo'ladi, o'quvchiga boradi, AI bilan solishtiriladi", async () => {
    const userId = (await prisma.user.findUniqueOrThrow({ where: { telegramId: BigInt(TG.student) } })).id;
    const bands = (v: number) => ESSAY_RUBRIC.map((c) => ({ key: c.key, label: c.label, max: c.max, score: v, comment: null }));
    const mk = (status: "AI_CHECKED" | "AI_CHECKING") =>
      prisma.essay.create({
        data: {
          userId,
          mode: "AI",
          prompt: `Ustoz ham ${status}`,
          text: TEXT,
          status,
          reviews: status === "AI_CHECKED" ? { create: { source: "AI", criteria: bands(1), totalScore: 12, provider: "test" } } : undefined,
        },
      });
    const e = await mk("AI_CHECKED");
    const busy = await mk("AI_CHECKING");
    const body = { criteria: ESSAY_RUBRIC.map((c, i) => ({ key: c.key, score: 1.5, comment: i === 0 ? "Uslub yaxshi" : null })), feedback: "Ustoz taqrizi" };
    const audio = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(4000, 3)]);
    const voice = () =>
      app.inject({ method: "POST", url: `/api/admin/hw-essays/${e.id}/voice`, headers: { ...H, "content-type": "audio/webm" }, payload: audio });
    const agreement = async () => (await req("GET", "/admin/offline-essays/agreement")).json();
    const before = await agreement();

    // AI tugamagan essega va o'quvchiga ruxsat yo'q; ovozli izoh — faqat ustoz baholagandan keyin
    expect((await req("POST", `/admin/hw-essays/${busy.id}/review`, body)).statusCode).toBe(409);
    expect((await req("POST", `/admin/hw-essays/${e.id}/review`, body, S)).statusCode).toBe(403);
    expect((await voice()).statusCode).toBe(409);

    await notifyQ.obliterate({ force: true });
    const r = await req("POST", `/admin/hw-essays/${e.id}/review`, body);
    expect(r.json()).toEqual({ totalScore: 18 });
    const texts = (await notifyQ.getJobs(["waiting", "delayed"])).map((j) => j.data.text);
    expect(texts.some((t) => t.includes("ustoz ham tekshirdi") && t.includes("18 / 24"))).toBe(true);

    // Holat o'zgarmaydi (AI esse), lekin o'quvchi ustoz bahosini ko'radi
    const d = (await req("GET", `/essays/${e.id}`, undefined, S)).json();
    expect(d.status).toBe("AI_CHECKED");
    expect(d.reviews.map((x: { source: string; totalScore: number }) => [x.source, x.totalScore])).toEqual([
      ["AI", 12],
      ["TEACHER", 18],
    ]);
    expect(d.reviews[1].criteria[0].comment).toBe("Uslub yaxshi"); // band ostidagi ustoz izohi o'quvchiga boradi
    expect((await req("GET", "/essays", undefined, S)).json().find((x: { id: string }) => x.id === e.id).score.total).toBe(18);
    expect((await req("GET", `/admin/essay-log/${e.id}`)).json().reviews).toHaveLength(2);

    // AI va ustoz solishtiruviga qo'shildi: AI har bandda 0,5 past
    const after = await agreement();
    expect(after.count).toBe(before.count + 1);
    expect(after.lower).toBe(before.lower + 1);

    // Qayta baholash: bitta ustoz bahosi qoladi, xabar «qayta baholandi»; endi ovozli izoh mumkin
    expect((await req("POST", `/admin/hw-essays/${e.id}/review`, { ...body, criteria: body.criteria.map((c) => ({ ...c, score: 2 })) })).json()).toEqual({
      totalScore: 24,
    });
    expect(await prisma.essayReview.count({ where: { essayId: e.id, source: "TEACHER" } })).toBe(1);
    // Eski baho izsiz yo'qolmaydi: audit jurnalida
    const log = await prisma.auditLog.findFirst({ where: { action: "essay.review", entityId: e.id }, orderBy: { createdAt: "desc" } });
    expect(log?.meta).toMatchObject({ total: 24, prev: { totalScore: 18 } });
    expect((await notifyQ.getJobs(["waiting", "delayed"])).some((j) => j.data.text.includes("qayta baholandi"))).toBe(true);
    expect((await voice()).statusCode).toBe(201);

    // «Baholash» ikki-uch marta tez bosildi (parallel so'rov): bitta baho, bitta audit, bitta xabar
    const twice = await mk("AI_CHECKED");
    await notifyQ.obliterate({ force: true });
    const clicks = await Promise.all([1, 2, 3].map(() => req("POST", `/admin/hw-essays/${twice.id}/review`, body)));
    expect(clicks.map((c) => c.json())).toEqual([{ totalScore: 18 }, { totalScore: 18 }, { totalScore: 18 }]);
    expect(await prisma.essayReview.count({ where: { essayId: twice.id, source: "TEACHER" } })).toBe(1);
    expect(await prisma.auditLog.count({ where: { action: "essay.review", entityId: twice.id } })).toBe(1);
    expect((await notifyQ.getJobs(["waiting", "delayed"])).filter((j) => j.data.text.includes("ustoz ham tekshirdi"))).toHaveLength(1);
    await prisma.essay.deleteMany({ where: { id: { in: [e.id, busy.id, twice.id] } } });
  });
});
