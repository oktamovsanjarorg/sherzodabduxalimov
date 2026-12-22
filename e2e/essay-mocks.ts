import type { Page } from "@playwright/test";
import { ESSAY_RUBRIC, type EssayConfig, type EssayReviewView, type MyEssayDetail, type MyEssaySummary, type PageAnnotations } from "@onatili/shared";

// R-05 testlari uchun server javoblari (shakli packages/shared essay-types)
export const NOW = new Date().toISOString();
export const PROMPT = "Texnologiya inson muloqotini boyitadimi yoki kambagʻallashtiradimi?";
export const CONFIG: EssayConfig = {
  aiEnabled: true,
  aiPhotoEnabled: true,
  aiDailyLimit: 2,
  aiUsedToday: 0,
  teacherPriceUzs: 25000,
  card: { number: "8600123456784417", holder: "Sh. Abduxalimov", note: null },
  staffPreview: false,
  trialUsed: false,
  aiTrialUsed: false,
};

export const bandsOf = (scores: number[]) => ESSAY_RUBRIC.map((c, i) => ({ key: c.key, label: c.label, group: c.group, score: scores[i] ?? 0, max: c.max }));
export const TEACHER_SCORES = [2, 2, 1.5, 2, 2, 1.5, 1.5, 1, 2, 1.5, 2, 2];
export const AI_SCORES = [1.5, 1.5, 1.5, 1.5, 1.5, 1.5, 1.5, 0.5, 1.5, 1.5, 1.5, 2];

export function review(source: "AI" | "TEACHER", scores: number[], extra: Partial<EssayReviewView> = {}): EssayReviewView {
  return {
    source,
    reviewer: source === "TEACHER" ? "Sherzod Abduxalimov" : null,
    criteria: bandsOf(scores).map((b) => ({
      key: b.key,
      label: b.label,
      score: b.score,
      max: b.max,
      comment: b.score / b.max <= 0.25 ? "5 ta vergul qoʻyilmagan" : null,
    })),
    totalScore: scores.reduce((s, x) => s + x, 0),
    maxScore: 24,
    feedback:
      source === "TEACHER"
        ? "Xulosa qismi kuchli chiqibdi. Punktuatsiyaga eʼtibor bering."
        : "Fikringiz aniq, tuzilish joyida. Ikkinchi qarashga dalil keltirilmagan.",
    mistakes: source === "AI" ? [{ wrong: "xech qachon", right: "hech qachon", note: "imlo", type: "spelling" }] : [],
    special: null,
    annotations: null,
    tips: source === "AI" ? [{ focus: "punctuation", text: "Kirish soʻzdan keyin vergul qoʻying.", example: "Menimcha, kitob..." }] : [],
    createdAt: NOW,
    ...extra,
  };
}

export const MARKS: PageAnnotations = {
  strokes: [],
  marks: [
    { x: 0.2, y: 0.3, type: "punctuation", note: null },
    { x: 0.5, y: 0.6, type: "spelling", note: "hech qachon" },
  ],
};

export function essay(over: Partial<MyEssayDetail> = {}): MyEssayDetail {
  return {
    id: "essay-1",
    mode: "AI",
    prompt: PROMPT,
    status: "AI_CHECKED",
    score: null,
    source: null,
    bands: [],
    groupEssay: false,
    createdAt: NOW,
    text: null,
    pages: 2,
    priceUzs: null,
    error: null,
    payment: null,
    reviews: [],
    voice: null,
    annotations: null,
    ...over,
  };
}

export const summary = (d: MyEssayDetail): MyEssaySummary => ({
  id: d.id,
  mode: d.mode,
  prompt: d.prompt,
  status: d.status,
  score: d.score,
  source: d.source,
  bands: d.bands,
  groupEssay: d.groupEssay,
  createdAt: d.createdAt,
});

/** Varaq rasmi: chiziqli qog'oz rangidagi 3:4 PNG */
export async function samplePng(page: Page): Promise<Buffer> {
  const b64 = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 600;
    c.height = 800;
    const g = c.getContext("2d");
    if (!g) return "";
    g.fillStyle = "#fffefa";
    g.fillRect(0, 0, 600, 800);
    g.fillStyle = "#334";
    for (let y = 60; y < 760; y += 36) g.fillRect(50, y, 460, 6);
    return c.toDataURL("image/png").split(",")[1];
  });
  return Buffer.from(b64, "base64");
}

export interface Mocks {
  config?: Partial<EssayConfig>;
  list?: MyEssaySummary[];
  detail?: MyEssayDetail;
  png?: Buffer;
}

/** Esse API javoblari (GET va POST alohida): signUpStudent'dan oldin chaqiriladi */
export async function mockEssays(page: Page, m: Mocks = {}) {
  await page.route("**/api/essays/config", (r) => r.fulfill({ json: { ...CONFIG, ...m.config } }));
  await page.route("**/api/essays/topics", (r) =>
    r.fulfill({
      json: [
        { prompt: "Kitob oʻqish odat boʻlishi kerakmi?", source: "GROUP_ESSAY", date: "2026-12-15T09:00:00.000Z", written: false },
        { prompt: "Yoshlar chet elda oʻqishi kerakmi?", source: "GROUP_ESSAY", date: "2026-12-10T09:00:00.000Z", written: true },
      ],
    }),
  );
  if (m.list) await page.route("**/api/essays", (r) => (r.request().method() === "GET" ? r.fulfill({ json: m.list }) : r.fallback()));
  if (m.detail) {
    const d = m.detail;
    await page.route(`**/api/essays/${d.id}`, (r) => r.fulfill({ json: d }));
    await page.route(`**/api/essays/${d.id}/pages/*`, (r) => r.fulfill({ contentType: "image/png", body: m.png ?? Buffer.alloc(0) }));
  }
}

export const path = (page: Page) => new URL(page.url()).pathname;
