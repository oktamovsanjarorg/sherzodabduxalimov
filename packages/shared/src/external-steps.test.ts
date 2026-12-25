import { describe, expect, it } from "vitest";
import { aiCostLabel, sinovDay, sinovProgress, sinovTodo } from "./external-steps";
import type { ExternalTestDetail } from "./external-types";
import { formatWhen } from "./format";

const row = (o: Partial<ExternalTestDetail["rows"][number]> = {}) =>
  ({ id: "r", student: { id: "s", name: "A" }, outsider: false, essayScore: 10, ...o }) as ExternalTestDetail["rows"][number];
const test = (rows: ExternalTestDetail["rows"], o: Partial<ExternalTestDetail> = {}) =>
  ({
    participants: rows.length,
    rasch: { calibrated: true, n: 1, items: [] },
    publishedAt: null,
    essayPublishedAt: null,
    audience: { students: 0, parents: 0 },
    essayAudience: { students: 0, parents: 0 },
    rows,
    ...o,
  }) as ExternalTestDetail;

describe("sinovProgress", () => {
  it("begona va bogʻlangan ism topilmagan hisoblanmaydi", () => {
    const p = sinovProgress(test([row(), row({ student: null }), row({ student: null, outsider: true })]));
    expect(p.unlinked).toBe(1);
    expect(p.steps[1]).toMatchObject({ state: "todo", title: "1 ta ism topilmadi", hint: "Bogʻlansa, natija unga ham boradi" });
    const two = sinovProgress(test([row({ student: null }), row({ student: null })]));
    expect(two.steps[1]).toMatchObject({ title: "2 ta ism topilmadi", hint: "Bogʻlansa, natija ularga ham boradi" });
    expect(sinovProgress(test([row()])).steps[1]).toMatchObject({ state: "done", title: "Ismlar", hint: "Hammasi bogʻlangan" });
    expect(p.current).toBe(2);
  });
  it("yozma ish baholanmaganlar soni; begona sanalmaydi", () => {
    const p = sinovProgress(test([row({ essayScore: null }), row({ essayScore: null, student: null, outsider: true }), row()]));
    expect(p.ungraded).toBe(1);
    expect(p.ready).toBe(false);
    expect(p.current).toBe(3);
  });
  it("yozma ishsiz sinovda 3-qadam oʻtkazib yuboriladi", () => {
    const p = sinovProgress(test([row({ essayScore: null })], { rasch: null }));
    expect(p.steps[2].state).toBe("skip");
    expect(p.ready).toBe(true);
    expect(p.current).toBe(4);
  });
  it("yuborish: test qismi va umumiy natija alohida sanaladi", () => {
    const step = (o: Partial<ExternalTestDetail>) => sinovProgress(test([row()], o)).steps[3];
    const at = "2026-12-20";
    expect(step({})).toMatchObject({ state: "todo", title: "Natijani yuborish", hint: "Hali yuborilmagan" });
    expect(step({ publishedAt: at })).toMatchObject({ state: "todo", hint: "Test yuborilgan, umumiy natija qoldi" });
    expect(step({ publishedAt: at, rasch: null }).state).toBe("done");
    expect(step({ publishedAt: at, essayPublishedAt: at }).state).toBe("done");
    // Yuborilgan vaqti qadamning oʻzida koʻrinadi (Toshkent vaqti)
    const sent = "2025-12-16T15:44:00.000Z";
    expect(step({ publishedAt: sent, rasch: null })).toMatchObject({ title: "Natija yuborildi", hint: formatWhen(Date.parse(sent)) });
    expect(step({ publishedAt: sent, essayPublishedAt: sent }).hint).toContain("Umumiy natija: ");
    // Keyin bog'langan o'quvchi yoki faqat ota-ona kutayotgan bo'lsa ham tugamagan
    expect(step({ publishedAt: at, essayPublishedAt: at, audience: { students: 3, parents: 1 } }).state).toBe("todo");
    expect(step({ publishedAt: at, essayPublishedAt: at, essayAudience: { students: 0, parents: 1 } }).state).toBe("todo");
  });
});

describe("sinovTodo", () => {
  const t = { participants: 24, matched: 23, outsiders: 0, publishedAt: "2026-12-23T10:00:00.000Z" };
  it("faqat bajarilmagan ish chiqadi; begona sanalmaydi", () => {
    expect(sinovTodo(t)).toEqual(["1 ta ism bogʻlanmagan"]);
    expect(sinovTodo({ ...t, outsiders: 1 })).toEqual([]);
    expect(sinovTodo({ ...t, publishedAt: null })).toEqual(["1 ta ism bogʻlanmagan", "Yuborilmagan"]);
  });
});

describe("sinovDay", () => {
  it("Toshkent kuni boʻyicha; sanasi yoʻq boʻlsa null", () => {
    expect(sinovDay("2025-12-21T20:00:00.000Z")).toContain("22-dekabr");
    expect(sinovDay(null)).toBeNull();
  });
});

describe("aiCostLabel", () => {
  it("ming xonalari boʻshliq bilan", () => {
    expect(aiCostLabel(181)).toBe("41 600");
    expect(aiCostLabel(0)).toBe("0");
    expect(aiCostLabel(2)).toBe("500");
  });
});
