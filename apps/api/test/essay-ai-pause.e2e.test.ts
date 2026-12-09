import { PrismaClient } from "@onatili/db";
import { ESSAY_AI_PAUSED } from "@onatili/shared";
import { UnrecoverableError, Worker } from "bullmq";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AiAccountError } from "../src/ai/account";
import { createEssayAiQueue } from "../src/ai/queue";
import {
  type AiAlerts,
  PAUSE_MARK,
  PauseGate,
  awaitsRequeue,
  isPaused,
  ownerAlerts,
  pauseOnAccountError,
  watchEssayAi,
  watchOpenaiBalance,
} from "../src/essays/ai-pause";
import { markEssayFailed } from "../src/essays/ai-runner";
import { redisConnection } from "../src/media/queue";

const prisma = new PrismaClient();
const TG = { owner: 900000951, student: 900000952 };
const queue = createEssayAiQueue(process.env.REDIS_URL ?? "redis://localhost:6381", "onatili-e2e-pause");

async function cleanup() {
  await prisma.user.deleteMany({ where: { telegramId: { in: Object.values(TG).map(BigInt) } } });
  await prisma.appSetting.deleteMany({ where: { key: { startsWith: "ai-alert:" } } });
}

/** Soxta alert: qaysi kalit bilan nima yuborilganini yozib boradi */
function recorder() {
  const calls: { key: string; text: string }[] = [];
  const alerts: AiAlerts = {
    send: async (provider, kind, text) => (calls.push({ key: `${provider}:${kind}`, text }), true),
    reset: async () => undefined,
  };
  return { calls, alerts };
}

describe("AI hisobi to'xtaganda esse chala baholanmaydi (e2e)", () => {
  let studentId: string;
  const essay = (status: "AI_CHECKING" | "AI_FAILED", aiError: string | null = null) =>
    prisma.essay.create({ data: { userId: studentId, prompt: "Kitob", text: "matn", status, aiError } });

  beforeAll(async () => {
    await cleanup();
    await queue.obliterate({ force: true });
    await prisma.user.create({ data: { telegramId: BigInt(TG.owner), firstName: "Ega", role: "TEACHER" } });
    studentId = (await prisma.user.create({ data: { telegramId: BigInt(TG.student), firstName: "O'quvchi" } })).id;
  });
  afterAll(async () => {
    await cleanup();
    await queue.obliterate({ force: true });
    await queue.close();
    await prisma.$disconnect();
  });

  it("hisob xatosi qayta urinilmaydi va egaga sababi bilan boradi; boshqa xato o'zgarmaydi", () => {
    const r = recorder();
    const out = pauseOnAccountError(new AiAccountError("deepseek", 402, "DeepSeek 402: Insufficient Balance"), r.alerts);
    expect(out).toBeInstanceOf(UnrecoverableError);
    expect((out as Error).message).toBe(`${PAUSE_MARK}DeepSeek 402: Insufficient Balance`);
    expect(r.calls).toHaveLength(1);
    expect(r.calls[0].key).toBe("deepseek:empty");
    expect(r.calls[0].text).toContain("DeepSeek hisobida mablag' tugagan");

    const plain = new Error("AI timeout");
    expect(pauseOnAccountError(plain, r.alerts)).toBe(plain);
    expect(r.calls).toHaveLength(1);
  });

  it("to'xtagan esse: o'quvchi sababini ko'radi, texnik sabab xodimlarga", async () => {
    const e = await essay("AI_CHECKING");
    await markEssayFailed(prisma, e.id, `${PAUSE_MARK}DeepSeek 402: Insufficient Balance`);
    const got = await prisma.essay.findUniqueOrThrow({ where: { id: e.id } });
    expect(got).toMatchObject({ status: "AI_FAILED", error: ESSAY_AI_PAUSED, aiError: `${PAUSE_MARK}DeepSeek 402: Insufficient Balance` });

    // Oddiy xato — avvalgidek: o'quvchiga umumiy matn (error null)
    const other = await essay("AI_CHECKING");
    await markEssayFailed(prisma, other.id, "AI timeout");
    expect(await prisma.essay.findUniqueOrThrow({ where: { id: other.id } })).toMatchObject({ status: "AI_FAILED", error: null, aiError: "AI timeout" });
  });

  it("qoldiq kam: ogohlantirish boradi, esselar navbatga qo'yilmaydi", async () => {
    const paused = await essay("AI_FAILED", `${PAUSE_MARK}DeepSeek 402`);
    const r = recorder();
    const out = await watchEssayAi({ apiKey: "k", prisma, queue, alerts: r.alerts, balance: async () => -0.02 });
    expect(out).toEqual({ balance: -0.02, requeued: 0 });
    expect(r.calls.map((c) => c.key)).toEqual(["deepseek:empty"]);
    expect(r.calls[0].text).toContain("mablag' tugagan");
    expect((await prisma.essay.findUniqueOrThrow({ where: { id: paused.id } })).status).toBe("AI_FAILED");
  });

  it("qoldiq tiklandi: faqat hisob sababli to'xtagan yangi esselar qayta tekshiruvga", async () => {
    await prisma.essay.deleteMany({ where: { userId: studentId } });
    const paused = await essay("AI_FAILED", `${PAUSE_MARK}DeepSeek 402`);
    const otherFail = await essay("AI_FAILED", "AI timeout");
    const old = await essay("AI_FAILED", `${PAUSE_MARK}DeepSeek 402`);
    await prisma.$executeRaw`UPDATE "Essay" SET "updatedAt" = now() - interval '8 days' WHERE id = ${old.id}`;

    const r = recorder();
    const out = await watchEssayAi({ apiKey: "k", prisma, queue, alerts: r.alerts, balance: async () => 10 });
    expect(out).toEqual({ balance: 10, requeued: 1 });
    expect(r.calls).toHaveLength(0);

    const rows = await prisma.essay.findMany({ where: { userId: studentId }, select: { id: true, status: true, error: true, aiError: true } });
    const by = new Map(rows.map((x) => [x.id, x]));
    expect(by.get(paused.id)).toMatchObject({ status: "AI_CHECKING", error: null, aiError: null });
    expect(by.get(otherFail.id)?.status).toBe("AI_FAILED");
    expect(by.get(old.id)?.status).toBe("AI_FAILED");
    const jobs = await queue.getJobs(["waiting", "delayed", "prioritized"]);
    expect(jobs.map((j) => j.data)).toEqual([{ essayId: paused.id }]);

    // Ikkinchi marta — navbatga qo'yiladigan narsa yo'q
    expect((await watchEssayAi({ apiKey: "k", prisma, queue, alerts: r.alerts, balance: async () => 10 })).requeued).toBe(0);
  });

  it("kalit yo'q yoki qoldiqni bilib bo'lmadi — hech narsa qilinmaydi", async () => {
    const r = recorder();
    expect(await watchEssayAi({ apiKey: undefined, prisma, queue, alerts: r.alerts, balance: async () => 10 })).toEqual({ balance: null, requeued: 0 });
    expect(await watchEssayAi({ apiKey: "k", prisma, queue, alerts: r.alerts, balance: async () => null })).toEqual({ balance: null, requeued: 0 });
    expect(r.calls).toHaveLength(0);
  });

  it("navbatda: hisob xatosi bir urinishdan keyin to'xtaydi (3 marta GPT'ga pul sarflanmaydi)", async () => {
    await queue.obliterate({ force: true });
    const r = recorder();
    let runs = 0;
    const worker = new Worker(
      queue.name,
      async () => {
        runs++;
        throw pauseOnAccountError(new AiAccountError("deepseek", 402, "DeepSeek 402"), r.alerts);
      },
      { connection: redisConnection(process.env.REDIS_URL ?? "redis://localhost:6381"), prefix: "onatili-e2e-pause" },
    );
    const failed = new Promise<{ attemptsMade: number; message: string }>((resolve) =>
      worker.on("failed", (job, err) => resolve({ attemptsMade: job?.attemptsMade ?? -1, message: err.message })),
    );
    await queue.add("grade", { essayId: "x" });
    const f = await failed;
    await worker.close();
    expect(runs).toBe(1);
    expect(isPaused(f.message)).toBe(true);
    expect((await queue.getJobs(["delayed", "waiting"])).length).toBe(0);
  });

  it("hisob xatosidan keyin yangi esselar AI'ga yuborilmaydi; qoldiq tiklansa darhol ochiladi", async () => {
    const gate = new PauseGate(60_000);
    expect(() => gate.check()).not.toThrow();
    pauseOnAccountError(new AiAccountError("deepseek", 401, "DeepSeek 401: invalid key"), recorder().alerts, gate);
    expect(() => gate.check()).toThrow(UnrecoverableError);
    expect(() => gate.check()).toThrow(`${PAUSE_MARK}DeepSeek 401: invalid key`);
    // Qoldiq kam — yopiq qoladi; yetarli — ochiladi
    await watchEssayAi({ apiKey: "k", prisma, queue, alerts: recorder().alerts, gate, balance: async () => 0.5 });
    expect(() => gate.check()).toThrow();
    await watchEssayAi({ apiKey: "k", prisma, queue, alerts: recorder().alerts, gate, balance: async () => 5 });
    expect(() => gate.check()).not.toThrow();
    // Muddat o'tsa o'zi ochiladi
    const short = new PauseGate(1);
    pauseOnAccountError(new AiAccountError("gpt", 402, "x"), recorder().alerts, short);
    await new Promise((r) => setTimeout(r, 5));
    expect(() => short.check()).not.toThrow();
  });

  it("o'quvchi to'xtagan esseni o'zi qayta yubormaydi (7 kun ichida avtomatik tekshiriladi)", async () => {
    const recent = await essay("AI_FAILED", `${PAUSE_MARK}DeepSeek 402`);
    expect(awaitsRequeue(recent)).toBe(true);
    expect(awaitsRequeue({ aiError: "AI timeout", updatedAt: new Date() })).toBe(false);
    expect(awaitsRequeue({ aiError: `${PAUSE_MARK}x`, updatedAt: new Date(Date.now() - 8 * 86_400_000) })).toBe(false);
  });

  it("egaga faqat ikki xabar: $1 qolganda va tugaganda; to'ldirilgach yana boshidan", async () => {
    const sent: string[] = [];
    // Har tekshiruvda yangi ownerAlerts: worker qayta ishga tushgani (deploy) xabarni takrorlamasin
    const check = async (usd: number) => {
      sent.length = 0;
      const alerts = ownerAlerts(prisma, async (chatId, text) => chatId === String(TG.owner) && sent.push(text));
      await watchEssayAi({ apiKey: "k", prisma, queue, alerts, balance: async () => usd });
      return [...sent];
    };
    expect(await check(2.5)).toEqual([]);
    expect(await check(1.01)).toEqual([]);
    expect(await check(0.97)).toEqual([expect.stringContaining("$0.97")]);
    expect(await check(0.5)).toEqual([]);
    expect(await check(0)).toEqual([expect.stringContaining("mablag' tugagan")]);
    expect(await check(-0.02)).toEqual([]);
    expect(await check(0.3)).toEqual([]); // tugagani aytilgan
    expect(await check(10)).toEqual([]);
    expect(await check(0.9)).toEqual([expect.stringContaining("$0.90")]);
  });

  it("bir vaqtda yiqilgan esselar bitta xabar beradi; reset faqat eski belgini o'chiradi", async () => {
    const sent: string[] = [];
    const alerts = ownerAlerts(prisma, async (chatId) => sent.push(chatId));
    const r = await Promise.all([1, 2, 3].map(() => alerts.send("gpt", "empty", "tugadi")));
    expect(r.filter(Boolean)).toHaveLength(1);
    expect(sent.filter((c) => c === String(TG.owner))).toHaveLength(1);
    expect(sent).not.toContain(String(TG.student));
    await alerts.reset("gpt", ["empty"], 60_000);
    expect(await alerts.send("gpt", "empty", "tugadi")).toBe(false);
    await alerts.reset("gpt", ["low"]);
    expect(await alerts.send("gpt", "empty", "tugadi")).toBe(false);
    await alerts.reset("gpt", ["empty"]);
    expect(await alerts.send("gpt", "empty", "tugadi")).toBe(true);
  });

  it("OpenAI: hisoblangan qoldiq $1 ga tushganda bitta xabar; qoldiq noma'lum bo'lsa — jim", async () => {
    await prisma.appSetting.deleteMany({ where: { key: { startsWith: "ai-alert:" } } });
    const sent: string[] = [];
    const alerts = ownerAlerts(prisma, async (chatId, text) => chatId === String(TG.owner) && sent.push(text));
    for (const usd of [null, 6.7, 0.95, 0.4, 0]) await watchOpenaiBalance(alerts, async () => usd);
    expect(sent).toEqual([expect.stringContaining("$0.95")]);
    await watchOpenaiBalance(alerts, async () => 10);
    await watchOpenaiBalance(alerts, async () => 0.8);
    expect(sent).toHaveLength(2);
  });
});
