import { describe, expect, it } from "vitest";
import { ESSAY_RUBRIC } from "./essay-types";
import { childLessonLine, essayBands, essayTrend, paymentNotice, paymentText } from "./today-types";

const criteria = (score: (key: string) => number) =>
  ESSAY_RUBRIC.map((c) => ({ key: c.key, label: c.label, score: score(c.key), max: c.max, comment: "izoh" }));

describe("essayBands", () => {
  it("12 band mezon tartibida, izohsiz", () => {
    const bands = essayBands(criteria((k) => (k === "punctuation" ? 0.5 : 2)).reverse());
    expect(bands.map((b) => b.key)).toEqual(ESSAY_RUBRIC.map((c) => c.key));
    expect(bands).toHaveLength(12);
    expect(bands.find((b) => b.key === "punctuation")).toEqual({ key: "punctuation", label: "Punktuatsiya", group: "Savodxonlik", score: 0.5, max: 2 });
  });

  it("maxsus holat, bo'sh yoki buzuq baho: bandlar yo'q", () => {
    expect(
      essayBands(
        criteria(() => 0),
        "OFF_TOPIC",
      ),
    ).toEqual([]);
    expect(essayBands([])).toEqual([]);
    expect(essayBands(null)).toEqual([]);
    expect(essayBands([{ label: "kalitsiz" }])).toEqual([]);
  });
});

describe("essayTrend", () => {
  const essay = (score: (key: string) => number) => ({ bands: essayBands(criteria(score)) });

  it("oxirgi 5 ta baholangan esse: o'rtacha, 5 bo'lim va eng zaif band", () => {
    const list = [...Array.from({ length: 5 }, () => essay((k) => (k === "punctuation" ? 0.5 : 1.5))), essay(() => 0)];
    const t = essayTrend([{ bands: [] }, ...list])!;
    expect(t.count).toBe(5);
    expect(t.avgTotal).toBe(17);
    expect(t.groups.map((g) => g.max)).toEqual([6, 6, 4, 4, 4]);
    expect(t.groups.find((g) => g.group === "Savodxonlik")).toMatchObject({ score: 2, max: 4 });
    expect(t.weakest).toEqual({ key: "punctuation", label: "Punktuatsiya", avg: 0.5, max: 2 });
  });

  it("baholangan esse yo'q: null; hammasi to'liq ball: zaif band yo'q", () => {
    expect(essayTrend([{ bands: [] }])).toBeNull();
    expect(essayTrend([essay(() => 2)])).toMatchObject({ avgTotal: 24, weakest: null });
  });
});

describe("paymentText", () => {
  const base = { feeUzs: 350_000, coveredUntil: "2026-12-10", daysLeft: null };

  it("muddat o'tgan: summa va qaysi kuni tugagani", () => {
    const text = { title: "350 000 soʻm toʻlashingiz kerak", sub: "Toʻlov muddati 10-dekabrda tugagan" };
    expect(paymentText({ ...base, level: "overdue" })).toEqual(text);
    expect(paymentText({ ...base, level: "due" })).toEqual(text);
  });

  it("muddat yaqin: necha kun qolgani, ertaga, bugun", () => {
    const sub = (daysLeft: number | null, coveredUntil: string | null = "2027-01-02") => paymentText({ ...base, level: "soon", coveredUntil, daysLeft })?.sub;
    expect(sub(3)).toBe("Toʻlov muddati 2-yanvarda tugaydi, 3 kun qoldi");
    expect(sub(1)).toBe("Toʻlov muddati ertaga tugaydi");
    expect(sub(0)).toBe("Toʻlov muddati bugun tugaydi");
    expect(sub(null)).toBe("Toʻlov muddati 2-yanvarda tugaydi");
    expect(sub(null, null)).toBe("Toʻlov muddati yaqinlashdi");
  });

  it("summa yoki sana yo'q bo'lsa ham tugal gap", () => {
    expect(paymentText({ ...base, level: "overdue", feeUzs: null, coveredUntil: null })).toEqual({
      title: "Oylik toʻlovni toʻlashingiz kerak",
      sub: "Toʻlov muddati oʻtib ketgan",
    });
    expect(paymentText({ ...base, level: "due", coveredUntil: null })?.sub).toBe("Toʻlov muddati keldi");
    expect(paymentText({ ...base, level: "none" })).toBeNull();
  });
});

describe("paymentNotice", () => {
  const today = "2026-12-18";
  it("muddatga 3 kun qolganda ogohlantiradi, undan oldin yo'q", () => {
    expect(paymentNotice({ state: "PAID", coveredUntil: "2026-12-22" }, today)).toEqual({ level: "none", daysLeft: 4, overdueDays: null });
    expect(paymentNotice({ state: "PAID", coveredUntil: "2026-12-21" }, today)).toEqual({ level: "soon", daysLeft: 3, overdueDays: null });
    expect(paymentNotice({ state: "PAID", coveredUntil: today }, today)).toEqual({ level: "soon", daysLeft: 0, overdueDays: null });
  });

  it("muhlat ichida: muddati keldi; muhlatdan keyin: kechikkan", () => {
    expect(paymentNotice({ state: "DUE", coveredUntil: "2026-12-16" }, today)).toEqual({ level: "due", daysLeft: null, overdueDays: 2 });
    expect(paymentNotice({ state: "DEBTOR", coveredUntil: "2026-12-12" }, today)).toEqual({ level: "overdue", daysLeft: null, overdueDays: 6 });
  });

  it("hech to'lamagan, sanasiz va bepul o'quvchida ogohlantirish yo'q", () => {
    for (const state of ["NEW", "NO_START", "FREE"] as const) expect(paymentNotice({ state, coveredUntil: null }, today).level).toBe("none");
  });
});

describe("childLessonLine", () => {
  // 2026-12-18: juma
  const today = "2026-12-18";
  const rec = (date: string, status: "PRESENT" | "LATE" | "ABSENT" | "EXCUSED", grade: number | null = null, note: string | null = null) => ({
    date,
    status,
    grade,
    note,
  });

  it("bugun belgilangan: keldi (baho bilan), kechikdi, kelmadi", () => {
    expect(childLessonLine([rec(today, "PRESENT", 5)], "Du/Chor/Ju 14:00", today, 900)).toMatchObject({
      when: "today",
      tone: "good",
      text: "Darsga keldi, baho 5",
    });
    expect(childLessonLine([rec(today, "PRESENT")], null, today, 900).text).toBe("Darsga keldi");
    expect(childLessonLine([rec(today, "LATE", 4, "10 daqiqa")], null, today, 900)).toMatchObject({ text: "Darsga kechikib keldi, baho 4", note: "10 daqiqa" });
    expect(childLessonLine([rec(today, "ABSENT")], null, today, 900)).toMatchObject({ when: "today", tone: "bad", text: "Darsga kelmadi" });
    expect(childLessonLine([rec(today, "EXCUSED")], null, today, 900)).toMatchObject({ tone: "neutral", text: "Darsga sababli kelmadi" });
  });

  it("bugun dars bor, belgi yo'q: boshlanmagan bo'lsa vaqti, o'tgan bo'lsa «belgilanmagan»", () => {
    const recs = [rec("2026-12-16", "ABSENT")];
    expect(childLessonLine(recs, "Du/Chor/Ju 14:00", today, 13 * 60)).toMatchObject({
      when: "upcoming",
      date: today,
      tone: "neutral",
      text: "Bugun dars 14:00 da",
    });
    expect(childLessonLine(recs, "Du/Chor/Ju 14:00", today, 15 * 60)).toMatchObject({ when: "unmarked", text: "Bugungi dars davomati hali belgilanmagan" });
  });

  it("bugun dars yo'q yoki jadval tushunilmadi: oxirgi dars; yozuv yo'q: none", () => {
    expect(childLessonLine([rec("2026-12-17", "ABSENT")], "Se/Pay/Shan 9:00", today, 600)).toMatchObject({
      when: "last",
      date: "2026-12-17",
      tone: "bad",
      text: "Oxirgi darsga kelmadi",
    });
    expect(childLessonLine([rec("2026-12-16", "PRESENT", 4)], "tushunarsiz", today, 600).text).toBe("Oxirgi darsga keldi, baho 4");
    expect(childLessonLine([], null, today, 600)).toMatchObject({ when: "none", date: null, monthText: null });
  });

  it("oy bo'yicha gap: sababli kun va o'tgan oy hisobga kirmaydi", () => {
    const recs = [rec(today, "PRESENT"), rec("2026-12-16", "ABSENT"), rec("2026-12-14", "EXCUSED"), rec("2026-12-11", "LATE"), rec("2026-11-30", "ABSENT")];
    expect(childLessonLine(recs, null, today, 0).monthText).toBe("Dekabrda 3 ta darsdan 2 tasiga kelgan");
    expect(childLessonLine([rec(today, "PRESENT"), rec("2026-12-16", "PRESENT")], null, today, 0).monthText).toBe("Dekabrda 2 ta darsning hammasiga kelgan");
  });
});
