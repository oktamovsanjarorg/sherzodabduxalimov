import { describe, expect, it } from "vitest";
import { extractUsage } from "../src/ai/usage";

describe("AI sarfi: javobdan tokenlar", () => {
  it("OpenAI, DeepSeek, Gemini", () => {
    expect(extractUsage("openai", { usage: { input_tokens: 1000, input_tokens_details: { cached_tokens: 200 }, output_tokens: 300 } })).toEqual({
      inputTokens: 1000,
      cachedTokens: 200,
      outputTokens: 300,
    });
    expect(extractUsage("deepseek", { usage: { prompt_tokens: 500, prompt_cache_hit_tokens: 100, completion_tokens: 50 } })).toEqual({
      inputTokens: 500,
      cachedTokens: 100,
      outputTokens: 50,
    });
    expect(extractUsage("openrouter", { usage: { prompt_tokens: 84, prompt_tokens_details: { cached_tokens: 4 }, completion_tokens: 155 } })).toEqual({
      inputTokens: 84,
      cachedTokens: 4,
      outputTokens: 155,
    });
    // Gemini: fikrlash tokenlari ham chiqishga qo'shiladi
    expect(extractUsage("gemini", { usageMetadata: { promptTokenCount: 800, candidatesTokenCount: 100, thoughtsTokenCount: 40 } })).toEqual({
      inputTokens: 800,
      cachedTokens: 0,
      outputTokens: 140,
    });
    expect(extractUsage("openai", { error: {} })).toBeNull();
  });
});
