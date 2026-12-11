import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { deepseekJson, deepseekText, reviewerBalance } from "../src/ai/deepseek";
import { getJson, postJson } from "../src/ai/http";

vi.mock("../src/ai/http", async (orig) => ({ ...(await orig<typeof import("../src/ai/http")>()), postJson: vi.fn(), getJson: vi.fn(), sleep: async () => {} }));
const post = vi.mocked(postJson);
const get = vi.mocked(getJson);
const reply = (content: string) => ({ status: 200, json: { choices: [{ message: { content } }] } });
const ask = (effort: "off" | "max" = "max") =>
  deepseekJson({ apiKey: "ds", routerKey: "or", model: "deepseek-flash", effort }, "s", "u", z.object({ ok: z.boolean() }));
const hosts = () => post.mock.calls.map((c) => [c[0], c[2]]);

beforeEach(() => {
  post.mockReset();
  get.mockReset();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("DeepSeek modeli OpenRouter orqali", () => {
  it("birinchi so'rov OpenRouter'ga, fikrlash `reasoning` maydonida", async () => {
    post.mockResolvedValue(reply('{"ok":true}'));
    expect(await ask()).toEqual({ ok: true });
    expect(hosts()).toEqual([["openrouter.ai", "or"]]);
    const body = post.mock.calls[0][3];
    expect(body).toMatchObject({ model: "deepseek/deepseek-v4.1-flash", reasoning: { effort: "xhigh" }, provider: { only: ["relace/fp4"] } });
    expect(body).not.toHaveProperty("thinking");
    await ask("off");
    expect(post.mock.calls[1][3]).toMatchObject({ reasoning: { enabled: false }, temperature: 0 });
  });
  it.each([
    ["mablag' tugagan", { status: 402, json: { error: { message: "Insufficient credits" } } }],
    ["kalit yaroqsiz", { status: 401, json: null }],
    ["bo'sh javob", reply(" ")],
  ])("%s — so'rov DeepSeek'ning o'ziga o'tadi", async (_n, bad) => {
    post.mockResolvedValueOnce(bad).mockResolvedValueOnce(reply('{"ok":true}'));
    expect(await ask()).toEqual({ ok: true });
    expect(hosts()).toEqual([
      ["openrouter.ai", "or"],
      ["api.deepseek.com", "ds"],
    ]);
    expect(post.mock.calls[1][3]).toMatchObject({ model: "deepseek-flash", thinking: { type: "enabled" }, reasoning_effort: "max" });
  });
  it("javob `reasoning` oxirida kelsa — o'sha olinadi; qoralama bilan tugamagan bo'lsa — DeepSeek", async () => {
    const misplaced = (reasoning: string) => ({ status: 200, json: { choices: [{ finish_reason: "stop", message: { content: null, reasoning } }] } });
    post.mockResolvedValueOnce(misplaced('Sxema {ok}. Qoralama {"ok":false}. Yakuniy: {"ok":true}'));
    expect(await ask()).toEqual({ ok: true });
    expect(hosts()).toHaveLength(1);
    post.mockReset();
    post.mockResolvedValueOnce(misplaced('Qoralama {"ok":false}, yana o\'ylayman')).mockResolvedValueOnce(reply('{"ok":true}'));
    expect(await ask()).toEqual({ ok: true });
    expect(hosts().map((h) => h[0])).toEqual(["openrouter.ai", "api.deepseek.com"]);
  });
  it("ulanish uzilsa yoki JSON buzuq bo'lsa ham DeepSeek'ning o'zi javob beradi", async () => {
    post.mockRejectedValueOnce(new Error("ECONNRESET")).mockResolvedValueOnce(reply("matn"));
    expect(await deepseekText({ apiKey: "ds", routerKey: "or", model: "deepseek-flash", system: "s", user: "u" })).toBe("matn");
    post.mockReset();
    post.mockResolvedValueOnce(reply("{buzuq")).mockResolvedValueOnce(reply('{"ok":true}'));
    expect(await ask()).toEqual({ ok: true });
    expect(hosts().map((h) => h[0])).toEqual(["openrouter.ai", "api.deepseek.com"]);
  });
  it("jami qoldiq: ikkala hisob, OpenRouter noma'lum bo'lsa — faqat DeepSeek", async () => {
    const ds = { status: 200, json: { balance_infos: [{ currency: "USD", total_balance: "2" }] } };
    get.mockImplementation(async (host) => (host === "openrouter.ai" ? { status: 200, json: { data: { total_credits: 5, total_usage: 1.5 } } } : ds));
    expect(await reviewerBalance("ds", "or")).toBe(5.5);
    get.mockImplementation(async (host) => (host === "openrouter.ai" ? { status: 401, json: null } : ds));
    expect(await reviewerBalance("ds", "or")).toBe(2);
  });
});
