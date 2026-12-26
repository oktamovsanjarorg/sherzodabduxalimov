import { describe, expect, it } from "vitest";
import { attentionLine, statsLines, statsMissing, studentsLine } from "./stats-text";
import type { TeacherStats } from "./stats-types";

const TODAY = "2026-12-26";
const EMPTY: TeacherStats = {
  month: "2026-12",
  range: { from: "2026-12-01", to: "2026-12-26" },
  students: { total: 30, offline: 25, online: 0, noGroup: 5, unreviewed: 0, newThisMonth: 6, active: 9 },
  attendance: { rate: null, lessons: 0, present: 0, late: 0, absent: 0, excused: 0, byGroup: [] },
  tests: { attempts: 0, avgPercent: null, weakTopics: [] },
  mocks: { attempts: 0, avgTotal: null, levels: [] },
  essays: { submitted: 0, checkedByTeacher: 0, checkedByAi: 0, avgScore: null, waiting: 0 },
  attention: [],
  top: [],
  weeks: [{ start: "2026-12-21", lessons: 0, tests: 0, essays: 0 }],
  income: null,
};

/** Son bilan soʻz orasidagi uzilmas boʻshliq oddiysiga */
const plain = (s: string) => s.replace(/\u00a0/g, " ");

describe("Statistika yozuvlari", () => {
  it("oʻquvchilar: 0 boʻlgani yozilmaydi", () => {
    expect(plain(studentsLine(EMPTY.students))).toBe("30 ta: 25 guruhda, 5 guruhsiz");
    expect(plain(studentsLine({ ...EMPTY.students, online: 2, unreviewed: 3 }))).toBe("30 ta: 25 guruhda, 2 online, 5 guruhsiz, 3 koʻrib chiqilmagan");
    expect(studentsLine({ ...EMPTY.students, total: 0, offline: 0, noGroup: 0 })).toBe("0 ta");
  });

  it("tasdiqlangan koʻrinishdagi olti qator", () => {
    const s: TeacherStats = {
      ...EMPTY,
      attendance: { ...EMPTY.attendance, rate: 91 },
      essays: { submitted: 11, checkedByTeacher: 1, checkedByAi: 2, avgScore: null, waiting: 17 },
    };
    expect(statsLines(s).map((l) => plain(`${l.label} ${l.value}`))).toEqual([
      "Oʻquvchilar 30 ta: 25 guruhda, 5 guruhsiz",
      "Faol oʻquvchilar 9 ta",
      "Davomat 91%",
      "Yuborilgan esse 11 ta",
      "Ustoz tekshirgan 1 ta",
      "AI tekshirgan 2 ta",
    ]);
  });

  it("maʼlumot boʻlsa qator qaytadi", () => {
    const s = { ...EMPTY, tests: { ...EMPTY.tests, attempts: 14, avgPercent: 72 }, essays: { ...EMPTY.essays, submitted: 1, avgScore: 15.5 } };
    expect(statsLines(s)).toContainEqual({ label: "Test natijasi", value: "72%, 14 ta test" });
    expect(statsLines(s)).toContainEqual({ label: "Oʻrtacha esse bahosi", value: "15,5 / 24" });
  });

  it("boʻsh kartalar bitta gapda, hammasi bor boʻlsa gap yoʻq", () => {
    expect(statsMissing(EMPTY, TODAY)).toBe(
      "Bu oy hali maʼlumot yoʻq: davomat, esselar, qiyin mavzular, sinov natijalari, eng yaxshi natijalar, haftalik faollik.",
    );
    const full: TeacherStats = {
      ...EMPTY,
      attendance: { ...EMPTY.attendance, rate: 90 },
      essays: { ...EMPTY.essays, checkedByAi: 1 },
      tests: { ...EMPTY.tests, weakTopics: [{ topicId: "t", title: "Fonetika", correctPercent: 40, answers: 9 }] },
      mocks: { ...EMPTY.mocks, attempts: 1 },
      top: [{ userId: "u", studentId: null, name: "A", group: null, avgPercent: 90, tests: 2 }],
      weeks: [{ start: "2026-12-21", lessons: 1, tests: 0, essays: 0 }],
    };
    expect(statsMissing(full, TODAY)).toBeNull();
    expect(statsMissing({ ...EMPTY, range: { from: "2026-11-01", to: TODAY } }, TODAY)).toMatch(/^Bu davrda hali maʼlumot yoʻq/);
  });

  it("eʼtibor kerak: guruh va sabablar bitta qatorda", () => {
    expect(attentionLine({ group: "Du-Chor-Ju 14:00", reasons: ["Bu oy 2 marta kelmadi"] })).toBe("Du-Chor-Ju 14:00, bu oy 2 marta kelmadi");
    expect(attentionLine({ group: null, reasons: ["Test natijasi past: oʻrtacha 40%", "Bu oy 3 marta kelmadi"] })).toBe(
      "Test natijasi past: oʻrtacha 40%, bu oy 3 marta kelmadi",
    );
  });
});
