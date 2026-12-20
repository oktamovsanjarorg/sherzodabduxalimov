import { describe, expect, it } from "vitest";
import { aiCostLabel, sinovProgress } from "./external-steps";
import type { ExternalTestDetail } from "./external-types";

const row = (o: Partial<ExternalTestDetail["rows"][number]> = {}) =>
  ({ id: "r", student: { id: "s", name: "A" }, outsider: false, essayScore: 10, ...o }) as ExternalTestDetail["rows"][number];
const test = (rows: ExternalTestDetail["rows"], o: Partial<ExternalTestDetail> = {}) =>
  ({
    participants: rows.length,
    rasch: { calibrated: true, n: 1, items: [] },
    publishedAt: null,
    audience: { students: 0, parents: 0 },
    rows,
    ...o,
  }) as ExternalTestDetail;

describe("sinovProgress", () => {
  it("begona va bogʻlangan ism topilmagan hisoblanmaydi", () => {
    const p = sinovProgress(test([row(), row({ student: null }), row({ student: null, outsider: true })]));
    expect(p.unlinked).toBe(1);
    expect(p.steps[1]).toMatchObject({ state: "todo", hint: "1 ta ism topilmadi" });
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
  it("eʼlon qilingan va kutayotgan yoʻq: tayyor", () => {
    expect(sinovProgress(test([row()], { publishedAt: "2026-12-20" })).steps[3].state).toBe("done");
    expect(sinovProgress(test([row()], { publishedAt: "2026-12-20", audience: { students: 3, parents: 1 } })).steps[3].state).toBe("todo");
  });
});

describe("aiCostLabel", () => {
  it("ming xonalari boʻshliq bilan", () => {
    expect(aiCostLabel(181)).toBe("41 600");
    expect(aiCostLabel(0)).toBe("0");
    expect(aiCostLabel(2)).toBe("500");
  });
});
