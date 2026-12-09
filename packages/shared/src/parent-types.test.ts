import { describe, expect, it } from "vitest";
import type { MyExternalResult } from "./external-types";
import { childHighlights, type ChildAttendanceRecord, type ChildDetail } from "./parent-types";

const rec = (date: string, status: ChildAttendanceRecord["status"]): ChildAttendanceRecord => ({ date, status, grade: null, note: null });
const test = (title: string, percent: number, rank = 5, participants = 10): MyExternalResult => ({
  id: title,
  title,
  subject: null,
  takenAt: null,
  correct: 0,
  questionCount: 30,
  score: 0,
  maxScore: 30,
  percent,
  scaledScore: null,
  grade: null,
  rank,
  participants,
});
const base = (p: Partial<Pick<ChildDetail, "attendance" | "tests" | "payments">> = {}) => ({
  attendance: { month: { came: 0, total: 0, late: 0, absent: 0, avgGrade: null }, records: [] },
  tests: [],
  pendingTests: [],
  essays: [],
  payments: { offline: null, subscription: null },
  ...p,
});
const TODAY = "2026-12-09";

describe("ota-ona uchun muhim belgilar", () => {
  it("ketma-ket kelmagan darslar sanaladi", () => {
    const h = childHighlights(
      base({
        attendance: {
          month: { came: 1, total: 3, late: 0, absent: 2, avgGrade: null },
          records: [rec("2026-12-08", "ABSENT"), rec("2026-12-06", "ABSENT"), rec("2026-12-04", "PRESENT")],
        },
      }),
      TODAY,
    );
    expect(h[0]).toEqual({ tone: "bad", text: "Oxirgi 2 darsga sababsiz kelmadi" });
  });

  it("bitta eski kelmaganlik ogohlantirish emas", () => {
    const h = childHighlights(
      base({ attendance: { month: { came: 0, total: 1, late: 0, absent: 1, avgGrade: null }, records: [rec("2026-11-20", "ABSENT")] } }),
      TODAY,
    );
    expect(h).toEqual([]);
  });

  it("to'lov kechikishi va test o'zgarishi", () => {
    const h = childHighlights(
      base({
        tests: [test("Dekabr", 72, 2, 12), test("Noyabr", 55)],
        payments: { offline: { feeUzs: 300000, coveredUntil: "2026-11-30", overdueDays: 9, history: [] }, subscription: null },
      }),
      TODAY,
    );
    expect(h.map((x) => x.text)).toEqual(["To'lov 9 kun kechikmoqda", "Oxirgi test natijasi oldingisidan 17% yuqori", "«Dekabr» testida 2-o'rin"]);
    expect(h[0]!.tone).toBe("bad");
  });

  it("hamma darsga kelgan bo'lsa maqtov", () => {
    const h = childHighlights(
      base({ attendance: { month: { came: 8, total: 8, late: 0, absent: 0, avgGrade: 4.5 }, records: [rec("2026-12-08", "PRESENT")] } }),
      TODAY,
    );
    expect(h).toEqual([{ tone: "good", text: "So'nggi 30 kunda birorta darsni qoldirmadi" }]);
  });
});
