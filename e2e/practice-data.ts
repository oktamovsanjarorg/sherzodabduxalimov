import type { Page } from "@playwright/test";
import type { CourseView, LessonDetail, LessonSummary, Me, TestSummary } from "@onatili/shared";
import { signUpStudent } from "./app";

// "Mashq" testlari uchun namunaviy kontent (shakli packages/shared CourseView, TestSummary; API tomoni apps/api/test/content.e2e.test.ts da)

export const lesson = (id: string, title: string, over: Partial<LessonSummary> = {}): LessonSummary => ({
  id,
  title,
  durationSec: null,
  isFree: false,
  locked: false,
  completed: false,
  openedAt: null,
  ...over,
});
export const topicTest = (id: string, title: string, over: Partial<TestSummary> = {}): TestSummary => ({
  id,
  title,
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
export const mockTest = (id: string, title: string, over: Partial<TestSummary> = {}) =>
  topicTest(id, title, { type: "MOCK", questionCount: 50, timeLimitSec: 10_800, ...over });

export const course = (...topics: [title: string, lessons: LessonSummary[], tests: TestSummary[]][]): CourseView => ({
  id: "kurs",
  title: "Ona tili",
  description: null,
  coverUrl: null,
  progress: { completed: 0, total: 0 },
  topics: topics.map(([title, lessons, tests]) => ({ id: title, title, lessons, tests })),
});

export const COURSE = course(
  ["Fonetika", [lesson("d1", "Unli tovushlar", { isFree: true }), lesson("d2", "Harf birikmalari: sh, ch, ng")], [topicTest("t1", "Fonetika testi")]],
  ["Leksikologiya", [lesson("d3", "Maʼnodosh soʻzlar")], [topicTest("t2", "Leksikologiya testi", { questionCount: 2, bestPercent: 80 })]],
  [
    "Adabiyot",
    [],
    [topicTest("t3", "Gʻazal tahlili", { withPassage: true, questionCount: 6 }), topicTest("t4", "Oʻqish matni", { withPassage: true, questionCount: 5 })],
  ],
);
export const MOCK = mockTest("m1", "Namunaviy sinov");

export const DETAIL: LessonDetail = {
  id: "d1",
  title: "Unli tovushlar",
  topicId: "Fonetika",
  topicTitle: "Fonetika",
  videoUrl: "https://t.me/namuna/1",
  video: null,
  content: "# Unli tovushlar\n\nOʻzbek tilida **oltita** unli bor: a, o, i, u, oʻ, e.\n\n- Lablangan: u, oʻ, o\n- Lablanmagan: i, e, a",
  attachments: [{ name: "Unli tovushlar jadvali.pdf", url: "https://example.com/jadval.pdf" }],
  completed: false,
  topicTests: [topicTest("t1", "Fonetika testi")],
  nextLessonId: "d2",
};

const FULL: Partial<Me> = { parentStatus: "APPROVED", trial: { limited: false, accepted: true, paid: true, used: [] } };

export interface PracticeMocks {
  courses?: CourseView[];
  mocks?: TestSummary[];
  me?: Partial<Me>;
}

/** Oʻquvchi kirgan, "Mashq" maʼlumoti testda berilgan. Yoʻl berilsa, ilova shu manzilda ochiladi */
export async function openPractice(page: Page, { courses = [COURSE], mocks = [MOCK], me = FULL }: PracticeMocks = {}, path = "/mashq") {
  const user = (m: Me): Me => ({ ...m, ...me });
  await page.route("**/api/auth/telegram", async (route) => {
    const res = await route.fetch();
    const body = (await res.json()) as { user: Me };
    await route.fulfill({ response: res, json: { ...body, user: user(body.user) } });
  });
  await page.route("**/api/me", async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, json: user((await res.json()) as Me) });
  });
  await page.route("**/api/me/today", async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, json: { ...(await res.json()), hasLessons: courses.length + mocks.length > 0 } });
  });
  await page.route("**/api/courses", (r) => r.fulfill({ json: courses }));
  await page.route("**/api/mocks", (r) => r.fulfill({ json: mocks }));
  await page.route("**/api/lessons/d1", (r) => r.fulfill({ json: DETAIL }));
  return signUpStudent(page, "Mashqchi", path);
}
