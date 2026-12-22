import { z } from "zod";
import type { BillingCard, MyPayment } from "./billing-types";

// ===================== Erkin esse (AI yoki ustoz tekshiradi) =====================

export type EssayModeName = "AI" | "TEACHER";
export type EssayStatusName = "DRAFT" | "AWAITING_PAYMENT" | "SUBMITTED" | "AI_CHECKING" | "AI_CHECKED" | "AI_FAILED" | "REVIEWED";

/**
 * Rasmiy mezon: "Ona tili va adabiyot fanidan yozma ish (esse)ni baholash mezoni" (BBA).
 * 12 ta band, har biri 2 / 1,5 / 1 / 0,5 / 0 ball, jami 24. `levels` — shu ballarga mos tavsif (2 balldan boshlab).
 */
export const ESSAY_RUBRIC = [
  {
    key: "style",
    group: "Topshiriq talablarining bajarilganligi",
    label: "Publitsistik uslub",
    max: 2,
    levels: [
      "Esse toʻliq publitsistik uslubda yozilgan",
      "Ayrim oʻrinlarda publitsistik uslubdan chekinilgan",
      "Esse qisman publitsistik uslubda yozilgan",
      "Esse toʻliq badiiy uslubda yozilgan",
      "Esse toʻliq soʻzlashuv uslubida yozilgan",
    ],
  },
  {
    key: "views",
    group: "Topshiriq talablarining bajarilganligi",
    label: "Qarashlar va shaxsiy fikr",
    max: 2,
    levels: [
      "Har ikkala qarash hamda shaxsiy qarash toʻla yoritilgan",
      "Har ikkala qarash yoritilgan, shaxsiy fikr yoritilmagan",
      "Qarashlarning bittasi toʻla yoritilgan",
      "Qarashlarning faqat bittasi qisman yoritilgan",
      "Qarashlar yoritilmagan",
    ],
  },
  {
    key: "evidence",
    group: "Topshiriq talablarining bajarilganligi",
    label: "Dalillar",
    max: 2,
    levels: [
      "Har ikkala qarash dalillar bilan asoslangan",
      "Faqat bitta qarash dalillangan",
      "Har ikkala qarash uchun ayrim dalillar vaziyatga mos emas",
      "Har ikkala qarash uchun dalillar vaziyatga mos emas",
      "Har ikkala qarash dalillanmagan",
    ],
  },
  {
    key: "parts",
    group: "Matn yaxlitligi",
    label: "Kirish, asosiy qism, xulosa",
    max: 2,
    levels: [
      "Kirish, asosiy qism va xulosa toʻla yoritilgan",
      "Qismlardan faqat ikkitasi toʻla yoritilgan",
      "Qismlardan ikkitasi yuza yoritilgan",
      "Qismlardan faqat bittasi toʻla yoritilgan",
      "Qismlardan faqat bittasi yuza yoritilgan",
    ],
  },
  {
    key: "structure",
    group: "Matn yaxlitligi",
    label: "Mantiqiy qurilish va xatboshilar",
    max: 2,
    levels: [
      "Xatolik yoʻq, xatboshilarga toʻgʻri ajratilgan",
      "1–2 oʻrinda xatolik",
      "3–4 oʻrinda xatolik",
      "5–6 oʻrinda xatolik",
      "7 va undan koʻp oʻrinda xatolik yoki xatboshilarga umuman ajratilmagan",
    ],
  },
  {
    key: "coherence",
    group: "Matn yaxlitligi",
    label: "Mantiqiy-mazmuniy izchillik",
    max: 2,
    levels: [
      "Izchillikka toʻliq rioya qilingan, fikr takrori yoʻq",
      "Fikr takrori 1–2 oʻrinda, izchillik buzilmagan",
      "Fikr takrori 3–4 oʻrinda, izchillik buzilgan",
      "Fikr takrori 5–6 oʻrinda, izchillik buzilgan",
      "Fikr takrori 7 va undan ortiq oʻrinda, izchillik buzilgan",
    ],
  },
  {
    key: "spelling",
    group: "Savodxonlik",
    label: "Imlo",
    max: 2,
    levels: [
      "Imlo xatosi umuman yoʻq",
      "Imlo xatosi 1–2 oʻrinda",
      "Imlo xatosi 3–4 oʻrinda",
      "Imlo xatosi 5–6 oʻrinda",
      "Imlo xatosi 7 va undan ortiq oʻrinda",
    ],
  },
  {
    key: "punctuation",
    group: "Savodxonlik",
    label: "Punktuatsiya",
    max: 2,
    levels: [
      "Punktuatsion xato umuman yoʻq",
      "Punktuatsion xato 1–2 oʻrinda",
      "Punktuatsion xato 3–4 oʻrinda",
      "Punktuatsion xato 5–6 oʻrinda",
      "Punktuatsion xato 7 va undan ortiq oʻrinda",
    ],
  },
  {
    key: "affixes",
    group: "Til birliklari uslubiyati",
    label: "Qoʻshimcha qoʻllash",
    max: 2,
    levels: ["Qoʻshimcha qoʻllash xatosi yoʻq", "1–2 oʻrinda", "3–4 oʻrinda", "5–6 oʻrinda", "7 va undan ortiq oʻrinda"],
  },
  {
    key: "wordUsage",
    group: "Til birliklari uslubiyati",
    label: "Soʻz qoʻllash (uslubiy)",
    max: 2,
    levels: ["Soʻz qoʻllash bilan bogʻliq uslubiy xato yoʻq", "1–2 oʻrinda", "3–4 oʻrinda", "5–6 oʻrinda", "7 va undan koʻp oʻrinda"],
  },
  {
    key: "lexicon",
    group: "Lugʻat boyligi",
    label: "Leksik xilma-xillik",
    max: 2,
    levels: [
      "Tasviriy ifodalar, maxsus leksik birliklar, barqaror birikmalardan unumli foydalanilgan",
      "Ulardan ayrim oʻrinlarda foydalanilgan",
      "Foydalanilgan, ayrim oʻrinlarda nooʻrin",
      "Leksik xilma-xillik yoʻq: nooʻrin foydalanilgan",
      "Leksik xilma-xillik yoʻq: foydalanilmagan",
    ],
  },
  {
    key: "purity",
    group: "Lugʻat boyligi",
    label: "Sheva, vulgarizm, varvarizm, parazit soʻzlar",
    max: 2,
    levels: [
      "Uchramaydi",
      "1–2 oʻrinda, uslubiy gʻalizlik yoʻq",
      "3–4 oʻrinda, uslubiy gʻalizlik bor",
      "5–6 oʻrinda, uslubiy gʻalizlik bor",
      "7 va undan koʻp oʻrinda, uslubiy gʻalizlik bor",
    ],
  },
] as const;
export const ESSAY_MAX_SCORE = ESSAY_RUBRIC.reduce((s, c) => s + c.max, 0); // 24
export type EssayCriterionKey = (typeof ESSAY_RUBRIC)[number]["key"];
/** Har bir band uchun mumkin bo'lgan ballar (levels tartibida) */
export const RUBRIC_STEPS = [2, 1.5, 1, 0.5, 0] as const;

/**
 * Esse tekshirilmaydigan holatlar (mezon va "Talablar" 31–32-bandlari).
 * Bunda 12 band baholanmaydi, umumiy ball qat'iy belgilanadi.
 */
export const ESSAY_SPECIAL = {
  OFF_TOPIC: { score: 2, label: "Mavzuga mos emas" },
  TOO_SHORT: { score: 2, label: "100 ta soʻzdan kam" },
  COPIED: { score: 2, label: "Boshqa manbadan koʻchirilgan" },
  ONLY_INTRO: { score: 0, label: "Faqat kirish qismi yozilgan" },
  CYRILLIC: { score: 0, label: "Toʻliq kirill alifbosida yozilgan" },
  BLANK: { score: 0, label: "Esse yozilmagan" },
} as const;
export type EssaySpecialKey = keyof typeof ESSAY_SPECIAL;

/** O'quvchiga ko'rsatiladigan talablar ("Esse yozilishiga qo'yiladigan talablar") */
export const ESSAY_REQUIREMENTS = [
  "Fikr-mulohazalaringizni publitsistik uslubda bayon qiling.",
  "Fikrlaringizni mantiqiy izchillikda, adabiy til meʼyorlariga amal qilgan holda ifodalang.",
  "Berilgan vaziyat matnini aynan koʻchirmang.",
  "Esse uch qismdan iborat boʻlsin: kirish, asosiy qism va xulosa.",
  "Reja tuzilmaydi, epigraf qoʻyilmaydi. Kamida 100 ta soʻz, faqat lotin yozuvida.",
] as const;

const CYR = /[\u0400-\u04FF]/g;
const LAT = /[A-Za-z\u02BB\u02BC'`ʻʼ]/g;
/** Matn (deyarli) to'liq kirillchami: harflarning 80% dan ko'pi kirill */
export function isMostlyCyrillic(text: string) {
  const c = (text.match(CYR) ?? []).length;
  const l = (text.match(LAT) ?? []).length;
  return c > 20 && c / (c + l) > 0.8;
}
export const countWords = (t: string) => (t.trim().match(/[\p{L}\p{N}'ʻʼ`-]+/gu) ?? []).length;

export const MAX_ESSAY_PAGES = 4;
/** AI varoq rasmida esse matnini topmadi (boshqa narsaning rasmi, xira yoki bo'sh varoq). Limitga hisoblanmaydi */
/** O'quvchi AI tekshiruvini o'zi bekor qilganda yoziladi */
export const ESSAY_CANCELLED = "Qayta yuborishingiz yoki esseni oʻchirishingiz mumkin.";
/** AI hisobi to'xtagan (mablag' tugagan va h.k.): esse chala baholanmaydi, hisob tiklangach o'zi qayta tekshiriladi */
export const ESSAY_AI_PAUSED = "AI tekshiruvi vaqtincha toʻxtadi. Ustozga xabar berildi: tiklangach essengiz oʻzi qayta tekshiriladi.";
export const NO_ESSAY_ERROR = "Rasmda esse matni topilmadi. Varoqni yorugʻ joyda, tekis va aniq qilib suratga oling.";
export const AI_ESSAY_DAILY_LIMIT = 2;
/** Guruhdagi o'quvchi to'lovi kechiksa (cheklangan rejim) ham kuniga shuncha AI esse tekshirtira oladi: esse to'lov sababli to'xtab qolmasin */
export const GROUP_AI_ESSAY_DAILY_LIMIT = 1;
export const ESSAY_STATUS_LABELS: Record<EssayStatusName, string> = {
  DRAFT: "Qoralama",
  AWAITING_PAYMENT: "Toʻlov kutilmoqda",
  SUBMITTED: "Ustoz tekshirmoqda",
  AI_CHECKING: "AI tekshirmoqda",
  AI_CHECKED: "AI tekshirdi",
  AI_FAILED: "AI tekshira olmadi",
  REVIEWED: "Ustoz tekshirdi",
};

export interface EssayReviewView {
  source: "AI" | "TEACHER";
  reviewer: string | null;
  criteria: { key: string; label: string; score: number; max: number; comment: string | null }[];
  totalScore: number;
  maxScore: number;
  feedback: string | null;
  /** Faqat AI: topilgan xatolar */
  mistakes: { wrong: string; right: string; note: string | null; type?: string }[];
  /** Esse tekshirilmaydigan holat (2 yoki 0 ball) */
  special: { key: string; label: string } | null;
  /** AI: xatolarning varoq/matndagi joyi */
  annotations: import("./annotation-types").EssayAnnotations | null;
  /** AI: aniq tavsiyalar (eng zaif bandlar bo'yicha, namuna jumla bilan) */
  tips: { focus: string | null; text: string; example: string | null }[];
  createdAt: string;
}

/** Ustozning ovozli izohi */
export interface VoiceView {
  id: string;
  status: "PROCESSING" | "READY" | "FAILED";
  durationSec: number | null;
}
/** Ovozli izoh: ko'pi bilan 12 MB (taxminan 10 daqiqa) */
export const MAX_VOICE_BYTES = 12 * 1024 * 1024;

export interface MyEssaySummary {
  id: string;
  mode: EssayModeName;
  prompt: string;
  status: EssayStatusName;
  score: { total: number; max: number } | null;
  /** score kimniki: TEACHER — yakuniy baho, AI — taxmin; baho yo'q bo'lsa null */
  source: "TEACHER" | "AI" | null;
  /** 12 band mezon tartibida; baho yo'q yoki maxsus holat (mavzuga mos emas, ...) bo'lsa bo'sh */
  bands: import("./today-types").EssayBand[];
  /** Guruhda yozilgan esse (ustoz kiritgan) */
  groupEssay: boolean;
  createdAt: string;
}

export interface MyEssayDetail extends MyEssaySummary {
  text: string | null;
  pages: number;
  priceUzs: number | null;
  error: string | null;
  /** To'lov (faqat ustoz tekshiruvi) */
  payment: MyPayment | null;
  reviews: EssayReviewView[];
  voice: VoiceView | null;
  /** Ustozning belgilari (varoqlar va matn ustida) */
  annotations: import("./annotation-types").EssayAnnotations | null;
}

export interface EssayConfig {
  /** AI yozilgan matnni tekshira oladi */
  aiEnabled: boolean;
  /** AI qo'lyozma rasmini o'qiy oladi */
  aiPhotoEnabled: boolean;
  aiDailyLimit: number;
  aiUsedToday: number;
  /** Ustoz tekshiruvi narxi; null bo'lsa hali yoqilmagan */
  teacherPriceUzs: number | null;
  card: BillingCard | null;
  /** Xodim sinab ko'rmoqda: ustoz tekshiruvi to'lovsiz */
  staffPreview: boolean;
  /** Cheklangan rejimdagi bir martalik esse ishlatilgan: ustozga yangi esse yuborib boʻlmaydi */
  trialUsed: boolean;
  /** Xuddi shu, AI uchun. Guruh oʻquvchisida doim false: unga kuniga 1 ta AI tekshiruv bor */
  aiTrialUsed: boolean;
}

/** Esse mavzusi (topshiriq matni) uzunligi chegarasi, belgida (~150 so'z) */
export const ESSAY_PROMPT_MAX = 1000;

export const createEssayInput = z
  .object({
    mode: z.enum(["AI", "TEACHER"]),
    // Milliy sertifikat topshirig'i iqtibos + vazifadan iborat bo'ladi: 300 belgiga sig'masdi
    prompt: z.string().trim().min(3, "Esse mavzusini yozing").max(ESSAY_PROMPT_MAX, `Mavzu ${ESSAY_PROMPT_MAX} belgidan oshmasin`),
    text: z.string().trim().max(20_000).nullable().default(null),
  })
  // AI: matn yozilsa kamida 30 so'z; matnsiz bo'lsa varoq rasmlari yuklanadi
  .refine((d) => d.mode !== "AI" || !d.text || (d.text.match(/\S+/g)?.length ?? 0) >= 30, {
    message: "AI tekshiruvi uchun kamida 30 soʻzli matn kerak",
    path: ["text"],
  });
export type CreateEssayInput = z.infer<typeof createEssayInput>;

export const teacherEssayReviewInput = z.object({
  /** Maxsus holat tanlansa criteria e'tiborga olinmaydi */
  special: z.enum(["OFF_TOPIC", "TOO_SHORT", "COPIED", "ONLY_INTRO", "CYRILLIC", "BLANK"]).nullable().default(null),
  criteria: z
    .array(z.object({ key: z.string(), score: z.coerce.number().min(0).max(2), comment: z.string().trim().max(1000).nullable().default(null) }))
    .default([]),
  feedback: z.string().trim().max(5000).nullable().default(null),
});
export type TeacherEssayReviewInput = z.infer<typeof teacherEssayReviewInput>;

export interface AdminHwEssay {
  id: string;
  student: { id: string; name: string; username: string | null; phone: string | null };
  mode: EssayModeName;
  prompt: string;
  text: string | null;
  pages: number;
  status: EssayStatusName;
  /** AI tekshira olmagan bo'lsa sababi */
  error: string | null;
  createdAt: string;
  reviews: EssayReviewView[];
  voice: VoiceView | null;
  /** Ustozning belgilari (varoqlar va matn ustida) */
  annotations: import("./annotation-types").EssayAnnotations | null;
  /** Esseni admin panelda kiritgan xodim (o'quvchi o'zi yuborgan bo'lsa null) */
  enteredBy: string | null;
}

/** Rubrika bo'yicha umumiy ball: maxsus holat bo'lsa uning bali, aks holda 12 band (har biri 0..2, 0,5 qadam) yig'indisi */
export function rubricScore(special: EssaySpecialKey | null, criteria: { key: string; score: number }[]) {
  if (special) return { total: ESSAY_SPECIAL[special].score, criteria: [] as { key: string; label: string; max: number; score: number }[] };
  const items = ESSAY_RUBRIC.map((c) => {
    const got = criteria.find((x) => x.key === c.key)?.score ?? 0;
    return { key: c.key as string, label: c.label as string, max: c.max as number, score: Math.max(0, Math.min(c.max, Math.round(got * 2) / 2)) };
  });
  return { total: items.reduce((s, c) => s + c.score, 0), criteria: items };
}

// ===================== Admin: esse statistikasi va jurnali =====================

/** Statistika davri (kun). 0 = butun vaqt */
export const ESSAY_STATS_PERIODS = [7, 30, 90, 0] as const;
export type EssayStatsPeriod = (typeof ESSAY_STATS_PERIODS)[number];

export interface EssayScoreStats {
  /** Baholangan esselar soni */
  count: number;
  /** O'rtacha ball (24 dan); baholangan bo'lmasa null */
  avg: number | null;
  /** Ball oralig'i bo'yicha taqsimot: 0–6, 6,5–12, 12,5–18, 18,5–24 */
  buckets: { label: string; count: number }[];
  /** 12 band bo'yicha o'rtacha (maxsus holatlar hisobga olinmaydi): qaysi bandda zaif */
  criteria: { key: string; label: string; avg: number; max: number }[];
}

export interface AdminEssayStats {
  days: EssayStatsPeriod;
  totals: {
    /** Yuborilgan esselar (qoralamalarsiz) */
    essays: number;
    /** Kamida bitta esse yuborgan o'quvchilar */
    students: number;
    ai: number;
    aiChecked: number;
    aiFailed: number;
    teacher: number;
    teacherReviewed: number;
    /** Ustoz navbatida yoki to'lov kutilmoqda */
    teacherWaiting: number;
  };
  ai: EssayScoreStats;
  teacher: EssayScoreStats;
  /** AI qo'ygan maxsus holatlar (mavzuga mos emas, 100 so'zdan kam, ...) */
  specials: { key: string; label: string; count: number }[];
  /** Qaysi AI tekshirgan (deepseek, gemini, ...) */
  providers: { provider: string; count: number }[];
  /** Eng ko'p esse yuborgan o'quvchilar */
  topStudents: { id: string; name: string; username: string | null; essays: number; aiAvg: number | null; teacherAvg: number | null; lastAt: string }[];
  /** Kunlar bo'yicha (Toshkent sanasi, YYYY-MM-DD) */
  daily: { date: string; ai: number; teacher: number }[];
}

/** Esse jurnali: har bir yuborilgan esse bitta qator */
export interface AdminEssayLogRow {
  id: string;
  student: { id: string; name: string; username: string | null };
  mode: EssayModeName;
  prompt: string;
  status: EssayStatusName;
  words: number | null;
  pages: number;
  ai: { score: number; special: string | null; provider: string | null } | null;
  teacher: { score: number; special: string | null; reviewer: string | null } | null;
  error: string | null;
  createdAt: string;
  /** Esseni admin panelda kiritgan xodim (o'quvchi o'zi yuborgan bo'lsa null) */
  enteredBy: string | null;
}
