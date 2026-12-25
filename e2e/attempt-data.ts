import type { Page } from "@playwright/test";
import type { AttemptQuestion, AttemptResult, AttemptState, MilliyBreakdown, ResultQuestion } from "@onatili/shared";
import { signUpStudent } from "./app";

// Test ishlash va natija uchun namunalar (shakli packages/shared AttemptState, AttemptResult; API tomoni apps/api testlarida)

const opts = (id: string, ...texts: string[]) => texts.map((text, i) => ({ id: `${id}-${"abcd"[i]}`, text }));
const base = { imageUrl: null, passage: null, points: 1, options: [] };
const GAZAL = {
  id: "p1",
  title: "Gʻazal (Alisher Navoiy)",
  body: Array.from({ length: 7 }, () => "Kecha kelgumdur debon ul sarvi gulroʻ kelmadi,\nKoʻzlarimga kecha tong otquncha uyqu kelmadi.").join("\n\n"),
};
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="#cfe0d4"/><text x="40" y="190" font-size="44">Gap boʻlaklari sxemasi</text></svg>`;
export const IMAGE = `data:image/svg+xml;utf8,${encodeURIComponent(SVG)}`;

export const SINGLE: AttemptQuestion = {
  ...base,
  id: "q1",
  type: "SINGLE",
  text: "Oʻzbek tilida nechta unli tovush bor?",
  options: opts("q1", "7 ta", "8 ta", "6 ta", "5 ta"),
};
export const TEXT: AttemptQuestion = { ...base, id: "q2", type: "TEXT", text: "«Kitob» soʻzida nechta boʻgʻin bor? Raqam bilan yozing." };
export const MULTIPLE: AttemptQuestion = {
  ...base,
  id: "q3",
  type: "MULTIPLE",
  text: "Quyidagilardan qaysilari unli tovush?",
  options: opts("q3", "a", "q", "oʻ", "ng"),
};
export const PASSAGE: AttemptQuestion = {
  ...base,
  id: "q4",
  type: "SINGLE",
  passage: GAZAL,
  text: "Baytda **qaysi sanʼat** qoʻllangan? Matnga tayanib, eng toʻgʻri javobni belgilang.",
  options: opts(
    "q4",
    "Tashbeh: maʼshuqaning qomati sarvga, yuzi esa gulga oʻxshatilgan va bu oʻxshatish butun gʻazal davomida takrorlanadi",
    "Tazod",
    "Mubolagʻa",
    "Tajohuli orif",
  ),
};
export const PICTURE: AttemptQuestion = {
  ...base,
  id: "q5",
  type: "SINGLE",
  imageUrl: IMAGE,
  text: "Sxemaga mos gapni toping.",
  options: opts("q5", "Bahor keldi.", "Kitob oʻqidim."),
};
export const ESSAY: AttemptQuestion = {
  ...base,
  id: "q6",
  type: "ESSAY",
  points: 24,
  text: "Texnologiya inson muloqotini boyitadimi yoki kambagʻallashtiradimi? Fikringizni asoslang.",
};
export const ALL = [SINGLE, TEXT, MULTIPLE, PASSAGE, PICTURE, ESSAY];

const now = Date.now();
export const state = (over: Partial<AttemptState> = {}): AttemptState => ({
  id: "a1",
  testId: "t1",
  testTitle: "Fonetika: 1-test",
  testType: "TOPIC",
  gradingScale: "NONE",
  status: "IN_PROGRESS",
  startedAt: new Date(now).toISOString(),
  deadlineAt: null,
  serverNow: new Date(now).toISOString(),
  questions: ALL,
  answers: [],
  ...over,
});
/** Vaqti cheklangan test: `left` soniya qolgan */
export const timed = (left: number, over: Partial<AttemptState> = {}) => {
  const t = Date.now();
  return state({ serverNow: new Date(t).toISOString(), deadlineAt: new Date(t + left * 1000).toISOString(), ...over });
};

export const reviewed = (q: AttemptQuestion, over: Partial<ResultQuestion> = {}): ResultQuestion => ({
  ...q,
  maxPoints: q.points,
  points: 0,
  isCorrect: false,
  correctOptionIds: [],
  correctText: null,
  explanation: null,
  yourOptionIds: [],
  yourText: null,
  pending: false,
  reviewComment: null,
  rubric: null,
  special: null,
  voice: null,
  textMarks: null,
  ...over,
});
const R1 = reviewed(SINGLE, { isCorrect: true, points: 1, correctOptionIds: ["q1-c"], yourOptionIds: ["q1-c"], explanation: "a, o, u, e, i, oʻ: jami 6 ta." });
const R2 = reviewed(TEXT, { correctText: "2", explanation: "Ki-tob: ikkita unli (i, o), demak ikkita boʻgʻin." });
const R3 = reviewed(MULTIPLE, { correctOptionIds: ["q3-a", "q3-c"], explanation: "a va oʻ: unli. q va ng: undosh." });
const R4 = reviewed(PASSAGE, { correctOptionIds: ["q4-b"], yourOptionIds: ["q4-a"] });

export const result = (over: Partial<AttemptResult> = {}): AttemptResult => ({
  id: "a1",
  testId: "t1",
  testTitle: "Fonetika: 1-test",
  status: "SUBMITTED",
  score: 1,
  maxScore: 4,
  percent: 25,
  pendingPoints: 0,
  gradingScale: "NONE",
  level: null,
  milliy: null,
  correctCount: 1,
  totalCount: 4,
  startedAt: "2026-12-20T09:00:00.000Z",
  finishedAt: "2026-12-20T09:05:18.000Z",
  canRetake: true,
  questions: [R1, R2, R3, R4],
  ...over,
});
/** Har xil ballik savollar va ustoz baholagan esse */
export const MIXED = result({
  score: 21.5,
  maxScore: 27.5,
  percent: 78,
  canRetake: false,
  questions: [
    { ...R1, points: 2.5, maxPoints: 2.5 },
    { ...R2, yourText: "3" },
    reviewed(ESSAY, {
      isCorrect: true,
      points: 19,
      maxPoints: 24,
      yourText: "Texnologiya bugun hayotimizning bir qismi.",
      reviewComment: "Dalillar yaxshi tanlangan. Vergulga eʼtibor.",
      rubric: [{ key: "k1", label: "Mavzuning yoritilishi", max: 2, score: 1.5 }],
    }),
  ],
});
const MILLIY: MilliyBreakdown = {
  test: { correct: 1, total: 4, theta: 0.42, scaled: 53.4, calibrated: true, sampleSize: 216 },
  essay: { score24: 21, scaled: 69 },
  essayPending: false,
  total: 61.2,
  level: { code: "B+", label: "B+ daraja" },
  university: { first: 75.9, second: 51.4 },
};
export const MILLIY_DONE = result({ testTitle: "Milliy sinov", gradingScale: "MILLIY_SERTIFIKAT", percent: 71, level: MILLIY.level, milliy: MILLIY });
export const MILLIY_WAIT = result({
  testTitle: "Milliy sinov",
  gradingScale: "MILLIY_SERTIFIKAT",
  status: "EXPIRED",
  percent: 40,
  pendingPoints: 24,
  milliy: {
    ...MILLIY,
    essay: null,
    essayPending: true,
    total: null,
    level: null,
    university: null,
    test: { ...MILLIY.test, calibrated: false, sampleSize: 3 },
  },
  questions: [R1, R2, reviewed(ESSAY, { points: null, maxPoints: 24, pending: true, yourText: "Texnologiya hayotimizda." })],
});

export interface AttemptLog {
  saved: { questionId: string; optionIds: string[]; textAnswer: string | null }[];
  submits: number;
}

/** Oʻquvchi kirgan va test (yoki natija) sahifasida; saqlash va topshirish soʻrovlari `log` ga yoziladi */
export async function openAttempt(page: Page, data: AttemptState | AttemptResult, done: AttemptResult = result()): Promise<AttemptLog> {
  const log: AttemptLog = { saved: [], submits: 0 };
  await page.route("**/api/attempts/a1", (r) => r.fulfill({ json: data }));
  await page.route("**/api/attempts/a1/answers/*", (r) => {
    log.saved.push({ questionId: r.request().url().split("/").at(-1) ?? "", ...r.request().postDataJSON() });
    return r.fulfill({ json: { ok: true } });
  });
  await page.route("**/api/attempts/a1/submit", (r) => {
    log.submits++;
    return r.fulfill({ json: done });
  });
  await signUpStudent(page, "Testchi", "/attempt/a1");
  return log;
}

export const setDark = (page: Page, dark: boolean) =>
  page.evaluate((on) => {
    document.documentElement.dataset.scheme = on ? "dark" : "light";
  }, dark);
