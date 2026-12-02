import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { AiAccountError, accountReason } from "../src/ai/account";
import { deepseekBalance, deepseekJson } from "../src/ai/deepseek";
import { getJson, postJson } from "../src/ai/http";
import { openaiModel } from "../src/ai/openai";

vi.mock("../src/ai/http", async (orig) => ({ ...(await orig<typeof import("../src/ai/http")>()), postJson: vi.fn(), getJson: vi.fn(), sleep: async () => {} }));
const post = vi.mocked(postJson);
const get = vi.mocked(getJson);
const schema = z.object({ ok: z.boolean() });
const ds = () => deepseekJson({ apiKey: "k", model: "deepseek-flash", effort: "off" }, "s", "u", schema);
const gpt = () => openaiModel({ apiKey: "k", model: "gpt-6-luna", effort: "medium" }).ask("s", "u", schema);

beforeEach(() => {
  post.mockReset();
  get.mockReset();
});

describe("provayder xatolari: hisob xatosi alohida", () => {
  it("DeepSeek 402 — hisob xatosi, qayta urinilmaydi", async () => {
    post.mockResolvedValue({ status: 402, json: { error: { message: "Insufficient Balance" } } });
    const e = await ds().catch((x: unknown) => x);
    expect(e).toBeInstanceOf(AiAccountError);
    expect(e).toMatchObject({ provider: "deepseek", status: 402, message: "DeepSeek 402: Insufficient Balance" });
    expect(post).toHaveBeenCalledTimes(1);
  });
  it("DeepSeek 503 — oddiy xato, bir marta qayta urinadi", async () => {
    post.mockResolvedValue({ status: 503, json: null });
    const e = await ds().catch((x: unknown) => x);
    expect(e).not.toBeInstanceOf(AiAccountError);
    expect(post).toHaveBeenCalledTimes(2);
  });
  it("OpenAI insufficient_quota (429) va 401 — hisob xatosi", async () => {
    post.mockResolvedValue({ status: 429, json: { error: { code: "insufficient_quota", message: "You exceeded your current quota" } } });
    await expect(gpt()).rejects.toMatchObject({ name: "AiAccountError", provider: "gpt", status: 429 });
    expect(post).toHaveBeenCalledTimes(1);
    post.mockResolvedValue({ status: 401, json: { error: { message: "Incorrect API key sk-abc123" } } });
    const e = (await gpt().catch((x: unknown) => x)) as AiAccountError;
    expect(e).toBeInstanceOf(AiAccountError);
    expect(e.message).not.toContain("sk-abc123");
  });
  it("OpenAI oddiy 429 (band) — hisob xatosi emas", async () => {
    post.mockResolvedValue({ status: 429, json: { error: { code: "rate_limit_exceeded", message: "slow down" } } });
    const e = await gpt().catch((x: unknown) => x);
    expect(e).not.toBeInstanceOf(AiAccountError);
    expect(post).toHaveBeenCalledTimes(2);
  });
  it("egaga sabab: nima bo'ldi va nima qilish kerak", () => {
    expect(accountReason(new AiAccountError("deepseek", 402, ""))).toBe("DeepSeek hisobida mablag' tugagan. Hisobni to'ldiring.");
    expect(accountReason(new AiAccountError("gpt", 429, "OpenAI 429: insufficient_quota"))).toContain("OpenAI hisobida mablag' tugagan");
    expect(accountReason(new AiAccountError("gpt", 401, ""))).toContain("kaliti yaroqsiz");
  });
});

describe("DeepSeek qoldig'i", () => {
  it("USD qoldiq o'qiladi; xato yoki noma'lum javob — null", async () => {
    get.mockResolvedValue({ status: 200, json: { balance_infos: [{ currency: "USD", total_balance: "-0.02" }] } });
    expect(await deepseekBalance("k")).toBe(-0.02);
    get.mockResolvedValue({ status: 401, json: null });
    expect(await deepseekBalance("k")).toBeNull();
    get.mockResolvedValue({ status: 200, json: { balance_infos: [{ currency: "CNY", total_balance: "5" }] } });
    expect(await deepseekBalance("k")).toBeNull();
  });
});
