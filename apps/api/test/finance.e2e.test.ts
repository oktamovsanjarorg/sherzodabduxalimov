import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { PrismaClient } from "@onatili/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { recordAiUsage } from "../src/ai/usage";
import { OWNER, createApp, login } from "./helpers";

const prisma = new PrismaClient();
const TG = { owner: 900001101, assistant: 900001102 };
const MONTH = new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 7);

async function cleanup() {
  await prisma.user.deleteMany({ where: { telegramId: { in: Object.values(TG).map(BigInt) } } });
  await prisma.expense.deleteMany({ where: { note: { startsWith: "e2e" } } });
  await prisma.aiUsage.deleteMany({ where: { model: "e2e-model" } });
  await prisma.appSetting.deleteMany({ where: { key: "finance" } });
}

describe("Hisob-kitob (e2e)", () => {
  let app: NestFastifyApplication;
  let H: Record<string, string>;
  const req = (method: "GET" | "POST" | "PUT" | "DELETE", url: string, payload?: object, headers = H) =>
    app.inject({ method, url: `/api/admin/finance${url}`, headers, payload });

  beforeAll(async () => {
    await cleanup();
    app = await createApp();
    H = (await login(app, TG.owner, "Ega", OWNER)).headers;
  });
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
    await app?.close();
  });

  it("faqat ega: yordamchi ko'rmaydi", async () => {
    const a = await login(app, TG.assistant, "Yordamchi");
    await prisma.user.update({ where: { id: a.userId }, data: { role: "ASSISTANT", permissions: ["PAYMENTS", "STATS"] } });
    const again = await login(app, TG.assistant, "Yordamchi");
    expect((await req("GET", "", undefined, again.headers)).statusCode).toBe(403);
  });

  it("chiqim: qo'shish, oy hisobida, tahrirlash, o'chirish", async () => {
    await req("PUT", "/settings", { usdRate: 12000 });
    expect((await req("POST", "/expenses", { date: `${MONTH}-01`, category: "SERVER", amount: 150000, currency: "UZS", note: "e2e server" })).statusCode).toBe(
      201,
    );
    expect(
      (await req("POST", "/expenses", { date: `${MONTH}-02`, category: "AI", amount: 10, currency: "USD", provider: "openai", note: "e2e ai" })).statusCode,
    ).toBe(201);
    expect((await req("POST", "/expenses", { date: `${MONTH}-02`, category: "AI", amount: 0, currency: "USD" })).statusCode).toBe(400);
    const list = (await req("GET", `/expenses?month=${MONTH}`)).json();
    const ai = list.find((x: { note: string }) => x.note === "e2e ai");
    expect(ai).toMatchObject({ amountUzs: 120000, provider: "openai" });
    const s = (await req("GET", `?month=${MONTH}`)).json();
    expect(s.usdRateSource).toBe("manual");
    expect(s.months.at(-1).byCategory).toMatchObject({ SERVER: 150000, AI: 120000 });
    // Kirim faqat esse tekshiruvi to'lovlari (oylik to'lovlar bu yerda sanalmaydi)
    expect(s.months.at(-1)).not.toHaveProperty("offline");
    expect(typeof s.months.at(-1).essays).toBe("number");
    expect(
      (await req("PUT", `/expenses/${ai.id}`, { date: `${MONTH}-02`, category: "AI", amount: 20, currency: "USD", provider: "openai", note: "e2e ai" }))
        .statusCode,
    ).toBe(200);
    expect((await req("DELETE", `/expenses/${ai.id}`)).statusCode).toBe(200);
    expect((await req("DELETE", `/expenses/${ai.id}`)).statusCode).toBe(404);
    // Adashib o'chirilsa korzinkadan summasi bilan qaytadi
    const t = await prisma.trashItem.findFirstOrThrow({ where: { kind: "EXPENSE", entityId: ai.id } });
    expect(t.title).toContain("$20");
    expect((await app.inject({ method: "POST", url: `/api/admin/trash/${t.id}/restore`, headers: H })).statusCode).toBe(200);
    expect(await prisma.expense.findUniqueOrThrow({ where: { id: ai.id } })).toMatchObject({ amount: 20, note: "e2e ai" });
    expect((await req("DELETE", `/expenses/${ai.id}`)).statusCode).toBe(200);
  });

  it("AI: tokenlar narxi, kabinet qoldig'i + to'ldirish − sarf", async () => {
    await req("PUT", "/settings", {
      prices: { "e2e-model": { input: 1, cached: 0.1, output: 2 } },
      balances: { openai: { usd: 5, at: new Date(Date.now() - 60_000).toISOString() } },
    });
    // 1 mln kirish (keshsiz) + 0.5 mln chiqish = $2
    await prisma.aiUsage.create({ data: { provider: "openai", model: "e2e-model", inputTokens: 1_000_000, cachedTokens: 0, outputTokens: 500_000 } });
    await req("POST", "/expenses", { date: `${MONTH}-03`, category: "AI", amount: 3, currency: "USD", provider: "openai", note: "e2e topup" });
    const f = (await req("GET", "/ai")).json();
    const openai = f.providers.find((p: { provider: string }) => p.provider === "openai");
    expect(openai.balanceSource).toBe("estimate");
    // Admin kalit yo'q: sarf tokenlardan
    expect(openai.costSource).toBe("tokens");
    expect(openai.balance).toBeCloseTo(6, 4);
    expect(openai.today).toBeCloseTo(2, 4);
    expect(f.models.find((m: { model: string }) => m.model === "e2e-model")).toMatchObject({ requests: 1, usd: 2 });
  });

  it("javobdagi usage bazaga yoziladi (sink API ishga tushganda o'rnatiladi)", async () => {
    recordAiUsage("api.deepseek.com", "e2e-model", { usage: { prompt_tokens: 10, prompt_cache_hit_tokens: 0, completion_tokens: 5 } });
    await new Promise((r) => setTimeout(r, 300));
    expect(await prisma.aiUsage.count({ where: { model: "e2e-model", provider: "deepseek" } })).toBe(1);
  });
});
