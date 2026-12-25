import { describe, expect, it } from "vitest";
import type { Me } from "./api-types";
import type { CourseView, LessonSummary, TestSummary } from "./content-types";
import { hasLessons, hasTests, lessonLock, lockInfo, lockOfCode, pickLesson, pickMock, splitTopicTests, testLock } from "./practice";

type Who = Pick<Me, "accessMode" | "trial" | "parentStatus">;
const FULL: Who = { accessMode: "AUTO", parentStatus: "APPROVED", trial: { limited: false, accepted: true, paid: true, used: [] } };
const trial = (used: Me["trial"]["used"], over: Partial<Who> = {}): Who => ({
  accessMode: "AUTO",
  parentStatus: "NONE",
  trial: { limited: true, accepted: false, paid: false, used },
  ...over,
});
const lesson = (id: string, over: Partial<LessonSummary> = {}): LessonSummary => ({
  id,
  title: id,
  durationSec: null,
  isFree: false,
  locked: false,
  completed: false,
  openedAt: null,
  ...over,
});
const test = (id: string, over: Partial<TestSummary> = {}): TestSummary => ({
  id,
  title: id,
  type: "TOPIC",
  isFree: false,
  locked: false,
  questionCount: 4,
  timeLimitSec: null,
  bestPercent: null,
  inProgressAttemptId: null,
  withPassage: false,
  ...over,
});
const mock = (id: string, over: Partial<TestSummary> = {}) => test(id, { type: "MOCK", ...over });
const course = (...topics: [title: string, lessons: LessonSummary[], tests?: TestSummary[]][]): CourseView => ({
  id: "c",
  title: "Kurs",
  description: null,
  coverUrl: null,
  progress: { completed: 0, total: 0 },
  topics: topics.map(([title, lessons, tests = []]) => ({ id: title, title, lessons, tests })),
});

describe("Mashq: qaysi dars tepada", () => {
  const pick = (lessons: LessonSummary[], me = FULL) => {
    const p = pickLesson(me, [course(["Fonetika", lessons])]);
    return p && [p.kind, p.lesson.id];
  };

  it("hech narsa koʻrilmagan: birinchi dars", () => {
    expect(pick([lesson("a"), lesson("b")])).toEqual(["first", "a"]);
  });
  it("ochilib tugatilmagan dars davom ettiriladi, bir nechta boʻlsa oxirgi ochilgani", () => {
    const list = [lesson("a", { openedAt: "2026-12-01T10:00:00.000Z" }), lesson("b"), lesson("c", { openedAt: "2026-12-05T10:00:00.000Z" })];
    expect(pick(list)).toEqual(["resume", "c"]);
  });
  it("koʻrilganidan keyingisi; yopigʻi oʻtkazib yuboriladi", () => {
    const done = lesson("a", { completed: true, openedAt: "2026-12-01T10:00:00.000Z" });
    expect(pick([done, lesson("b", { locked: true }), lesson("c")])).toEqual(["next", "c"]);
  });
  it("faqat yopiq darslar qolgan boʻlsa shuni aytadi; hammasi koʻrilgan yoki dars yoʻq boʻlsa null", () => {
    expect(pick([lesson("a", { completed: true }), lesson("b", { locked: true })])).toEqual(["locked", "b"]);
    expect(pick([lesson("a", { completed: true })])).toBeNull();
    expect(pick([])).toBeNull();
  });
  it("sinov rejimida bitta dars ochilgan: oʻsha davom etadi, boshqasi yopiq", () => {
    const opened = lesson("b", { openedAt: "2026-12-01T10:00:00.000Z" });
    expect(pick([lesson("a"), opened], trial(["LESSON"]))).toEqual(["resume", "b"]);
    expect(pick([lesson("a"), { ...opened, completed: true }], trial(["LESSON"]))).toEqual(["locked", "a"]);
  });
});

describe("Mashq: qaysi sinov tepada", () => {
  const pick = (mocks: TestSummary[], me = FULL) => pickMock(me, mocks)?.id ?? null;
  it("boshlangani, keyin ishlanmagani, keyin ishlangani, oxirida yopigʻi va qoralama", () => {
    const draft = mock("qoralama", { isDraft: true });
    const locked = mock("yopiq", { locked: true });
    const done = mock("ishlangan", { bestPercent: 70 });
    const fresh = mock("yangi");
    const started = mock("boshlangan", { inProgressAttemptId: "x" });
    expect(pick([draft, locked, done, fresh, started])).toBe("boshlangan");
    expect(pick([draft, locked, done, fresh])).toBe("yangi");
    expect(pick([draft, locked, done])).toBe("ishlangan");
    expect(pick([draft, locked])).toBe("yopiq");
    expect(pick([draft])).toBe("qoralama");
    expect(pick([])).toBeNull();
  });
});

describe("Mashq: boʻlimlar", () => {
  it("dars boʻlmasa ham test boʻlsa, Testlar bor; hech narsa boʻlmasa ikkisi ham yoʻq", () => {
    const onlyTest = [course(["Fonetika", [], [test("t")]])];
    expect([hasLessons(onlyTest), hasTests(onlyTest, [])]).toEqual([false, true]);
    expect([hasLessons([course(["Boʻsh", []])]), hasTests([course(["Boʻsh", []])], [])]).toEqual([false, false]);
    expect(hasTests([], [mock("m")])).toBe(true);
    expect(hasLessons([course(["Fonetika", [lesson("a")]])])).toBe(true);
  });
  it("har test bitta roʻyxatda: matnga tayangani alohida, yagona mavzu testi belgilanadi", () => {
    const s = splitTopicTests([course(["Fonetika", [], [test("f"), test("matn", { withPassage: true })]], ["Leksika", [], [test("l1"), test("l2")]])]);
    expect(s.topic.map((t) => [t.test.id, t.topicTitle, t.only])).toEqual([
      ["f", "Fonetika", true],
      ["l1", "Leksika", false],
      ["l2", "Leksika", false],
    ]);
    expect(s.passage.map((t) => t.test.id)).toEqual(["matn"]);
  });
});

describe("Mashq: nega yopiq", () => {
  const CLOSED: Who = { ...FULL, accessMode: "CLOSED" };
  it("obuna yoʻq, ustoz yopgan, sinov imkoniyati ishlatilgan", () => {
    expect(lessonLock(FULL, lesson("a"))).toBeNull();
    expect(lessonLock(FULL, lesson("a", { locked: true }))).toBe("subscription");
    expect(lessonLock(CLOSED, lesson("a", { locked: true }))).toBe("closed");
    expect(testLock(trial(["TOPIC_TEST"]), test("t"))).toBe("trial");
    expect(testLock(trial(["TOPIC_TEST"]), mock("m"))).toBeNull();
    expect(testLock(trial(["MOCK"]), mock("m", { inProgressAttemptId: "x" }))).toBeNull();
    // Toʻliq ochilgan oʻquvchida eski sinov belgisi hech narsani yopmaydi
    expect(testLock({ ...FULL, trial: { ...FULL.trial, used: ["MOCK"] } }, mock("m"))).toBeNull();
  });
  it("server javobidagi kod ham shu sabablarga oʻtadi", () => {
    expect(lockOfCode(FULL, "SUBSCRIPTION_REQUIRED")).toBe("subscription");
    expect(lockOfCode(CLOSED, "SUBSCRIPTION_REQUIRED")).toBe("closed");
    expect(lockOfCode(FULL, "TRIAL_LIMIT")).toBe("trial");
    expect(lockOfCode(FULL, undefined)).toBeNull();
  });
  it("matn sababni va keyingi ishni aytadi: avval oʻquvchining oʻzi qila oladigani", () => {
    expect(lockInfo(FULL, "subscription", "dars")).toMatchObject({ title: "Bu dars hozir yopiq", action: { to: "subscribe" } });
    expect(lockInfo(CLOSED, "closed", "sinov")).toMatchObject({ title: "Bu sinov hozir yopiq", action: { to: "chat" } });
    const none = lockInfo(trial(["LESSON"]), "trial", "dars");
    expect(none.text).toContain("Hammasi ochilishi uchun kerak: ota-onangizni ulash, sizni ustoz tasdiqlashi, toʻlov.");
    expect(none.action.to).toBe("parents");
    expect(lockInfo(trial(["LESSON"], { parentStatus: "APPROVED" }), "trial", "dars").action.to).toBe("subscribe");
    const wait = lockInfo(trial(["MOCK"], { parentStatus: "PENDING", trial: { limited: true, accepted: true, paid: true, used: ["MOCK"] } }), "trial", "sinov");
    expect(wait.text).toContain("kerak: ota-onangizni ustoz tasdiqlashi.");
    expect(wait.action.to).toBe("chat");
  });
});
