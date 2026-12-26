import { describe, expect, it, vi } from "vitest";
import { withoutPrivate } from "../src/advisor/summary/facts";
import { summaryModel, summaryProblem, writeSummary } from "../src/advisor/summary/write";
import type { AskModel } from "../src/ai/ask";

const FACTS = {
  sinovlar: [
    { sana: "22-dekabr", foiz: 51, ball: "50,7" },
    { sana: "1-dekabr", foiz: 80 },
  ],
  zaif: [{ nomi: "Matn bilan ishlash", foiz: 40 }],
};
const GOOD = { holat: "Natijasi tushgan: 1-dekabrda 80% edi, oxirgi sinovda 51%", qadam: "Eng ko'p xatosi matn bilan ishlashda, shundan boshlang." };
const model = (...answers: object[]) => {
  const ask = vi.fn(async () => answers.shift());
  return { m: { provider: "gpt", model: "x", effort: "low", ask } as unknown as AskModel, ask };
};

describe("AI xulosasi: javobni tekshirish", () => {
  it("toʻgʻri javob: ikki gap, tutuq belgisi va nuqta tuzatiladi", async () => {
    const { m, ask } = model(GOOD);
    expect(await writeSummary(m, FACTS)).toEqual([
      "Natijasi tushgan: 1-dekabrda 80% edi, oxirgi sinovda 51%.",
      "Eng koʻp xatosi matn bilan ishlashda, shundan boshlang.",
    ]);
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it("toʻqilgan raqam qabul qilinmaydi: sababi bilan bir marta qayta soʻraladi", async () => {
    const { m, ask } = model({ ...GOOD, holat: "Natijasi 29% ga tushgan." }, GOOD);
    expect((await writeSummary(m, FACTS))[0]).toContain("80%");
    expect((ask.mock.calls as unknown as string[][])[1]?.[1]).toContain("29 raqami JSONda yoʻq");
    const bad = model({ ...GOOD, holat: "Natijasi 29% ga tushgan." }, { ...GOOD, holat: "Natijasi 30% ga tushgan." });
    await expect(writeSummary(bad.m, FACTS)).rejects.toThrow(/qoidaga/);
    expect(bad.ask).toHaveBeenCalledTimes(2);
  });

  it("qoidalar: uzunlik, bitta gap, yozuv, raqam", () => {
    const step = "Matn bilan ishlashdan boshlang.";
    expect(summaryProblem(["Oxirgi sinovda bali 50.7.", step], FACTS)).toBeNull();
    expect(summaryProblem(["Oxirgi sinovda bali 50,7.", step], FACTS)).toBeNull();
    expect(summaryProblem(["", step], FACTS)).toMatch(/ikkala/);
    expect(summaryProblem(["Natijasi yaxshi emas.", step], FACTS)).toMatch(/raqam/);
    expect(summaryProblem([`Bali 51. ${"a".repeat(200)}`, step], FACTS)).toMatch(/uzun/);
    expect(summaryProblem(["Foizi 51 ga teng. Oldin 80 edi.", step], FACTS)).toMatch(/bitta gap/);
    expect(summaryProblem(["Результат 51%.", step], FACTS)).toMatch(/lotin/);
  });

  it("shaxsiy soʻzli mavzu nomi tushib qoladi, oddiysi qoladi", () => {
    const l = (label: string) => ({ label });
    const kept = withoutPrivate(
      [l("Leksika"), l("Sardor uchun test"), l("13-maktab nazorati"), l("Maktab lugʻati"), l("Bogʻlanish 901234567"), l("@sardor_r"), l("Rahimov varianti")],
      ["Sardor", "Rahimov", "13-maktab, 11-sinf", null],
    );
    expect(kept.map((k) => k.label)).toEqual(["Leksika", "Maktab lugʻati"]);
  });

  it("model: esse taqrizini yozadigani; AI oʻchiq boʻlsa yoʻq", () => {
    const env = {
      AI_PROVIDER: "deepseek",
      OPENAI_API_KEY: "k",
      OPENAI_MODEL: "a",
      OPENAI_REVIEW_MODEL: "b",
      DEEPSEEK_API_KEY: undefined,
      DEEPSEEK_MODEL: "d",
    } as const;
    expect(summaryModel(env)?.model).toBe("b");
    expect(summaryModel({ ...env, OPENAI_REVIEW_MODEL: undefined })?.model).toBe("a");
    expect(summaryModel({ ...env, OPENAI_API_KEY: undefined, DEEPSEEK_API_KEY: "k" })?.model).toBe("d");
    expect(summaryModel({ ...env, AI_PROVIDER: "none" })).toBeNull();
  });
});
