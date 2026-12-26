import type { AbsenceAhead, AbsenceReason } from "./absence";
import type { AttendanceStatusName } from "./attendance-types";
import { ESSAY_RUBRIC, type EssayCriterionKey } from "./essay-types";
import type { OfflinePayState } from "./offline-status";
import { formatSum } from "./billing-types";
import { alsoRest, restText } from "./pay-rest";
import { daysBetween } from "./period";
import { parseSchedule } from "./stats-types";

/** Mezonning bitta bandi (12 tadan biri): ro'yxat va "Bugun" uchun yengil ko'rinish, izohsiz */
export interface EssayBand {
  key: EssayCriterionKey;
  label: string;
  group: string;
  score: number;
  max: number;
}

interface StoredCriterion {
  key?: string;
  score?: number;
}

/**
 * Saqlangan baho (EssayReview.criteria) dan mezon tartibidagi 12 band.
 * Maxsus holatda (mavzuga mos emas, 100 so'zdan kam, ...) bandlar baholanmaydi: bo'sh ro'yxat
 */
export function essayBands(criteria: unknown, special?: string | null): EssayBand[] {
  if (special || !Array.isArray(criteria)) return [];
  const by = new Map((criteria as StoredCriterion[]).map((c) => [c?.key, c?.score]));
  if (!ESSAY_RUBRIC.some((c) => typeof by.get(c.key) === "number")) return [];
  return ESSAY_RUBRIC.map((c) => ({ key: c.key, label: c.label, group: c.group, score: Number(by.get(c.key) ?? 0), max: c.max }));
}

export interface EssayTrend {
  /** Nechta esse hisobga olindi (eng yangi n ta, bandlari borlari) */
  count: number;
  /** O'rtacha umumiy ball (24 dan) */
  avgTotal: number;
  groups: { group: string; score: number; max: number }[];
  /** Eng zaif band: o'rtacha ulushi eng past (teng bo'lsa mezondagi birinchisi) */
  weakest: { key: EssayCriterionKey; label: string; avg: number; max: number } | null;
}

const round1 = (x: number) => Math.round(x * 10) / 10;

/** Oxirgi n ta baholangan esse bo'yicha o'rtacha: umumiy, 5 bo'lim va eng zaif band. essays — eng yangisi birinchi */
export function essayTrend(essays: { bands: EssayBand[] }[], n = 5): EssayTrend | null {
  const used = essays.filter((e) => e.bands.length).slice(0, n);
  if (!used.length) return null;
  const avgOf = (key: string) => used.reduce((s, e) => s + (e.bands.find((b) => b.key === key)?.score ?? 0), 0) / used.length;
  const bands = ESSAY_RUBRIC.map((c) => ({ key: c.key, label: c.label, group: c.group, max: c.max, avg: avgOf(c.key) }));
  const groups: EssayTrend["groups"] = [];
  for (const b of bands) {
    let g = groups.find((x) => x.group === b.group);
    if (!g) groups.push((g = { group: b.group, score: 0, max: 0 }));
    g.score += b.avg;
    g.max += b.max;
  }
  const weakest = bands.reduce((a, b) => (b.avg / b.max < a.avg / a.max ? b : a));
  return {
    count: used.length,
    avgTotal: round1(bands.reduce((s, b) => s + b.avg, 0)),
    groups: groups.map((g) => ({ ...g, score: round1(g.score) })),
    weakest: weakest.avg < weakest.max ? { key: weakest.key, label: weakest.label, avg: round1(weakest.avg), max: weakest.max } : null,
  };
}

/** Ustoz bergan mavzu: o'quvchi guruhidagi guruh essesi (esse yuborishda bir bosishda tanlanadi) */
export interface EssayTopic {
  prompt: string;
  source: "GROUP_ESSAY";
  /** Mavzu berilgan kun (ISO) */
  date: string;
  /** Shu mavzuda essesi bor: guruhda yozilgan (ustoz kiritgan) yoki o'zi yuborgan */
  written: boolean;
}

export type TodayResult =
  | {
      kind: "TEST";
      /** ExternalResult id: /me/external/:id */
      id: string;
      title: string;
      /** Natija e'lon qilingan payt (ISO) */
      date: string;
      takenAt: string | null;
      grade: string | null;
      scaledScore: number | null;
      percent: number;
      rank: number;
      participants: number;
      /** Faqat test qismi: yozma ish natijasi hali yo'q */
      testOnly: boolean;
    }
  | {
      kind: "ESSAY";
      /** Essay id: /essays/:id */
      id: string;
      title: string;
      /** Baho qo'yilgan payt (ISO) */
      date: string;
      /** TEACHER: yakuniy baho; AI: taxmin */
      source: "TEACHER" | "AI";
      score: number;
      max: number;
      groupEssay: boolean;
    };

/** "Bugun"dagi bitta asosiy ish. Tartib: tekshirilayotgan esse, yangi natija, esse yozish, bugungi esse */
export type TodayMain =
  | { kind: "ESSAY_CHECKING"; essayId: string; prompt: string }
  | { kind: "NEW_RESULT"; result: TodayResult }
  | { kind: "WRITE_ESSAY" }
  | {
      kind: "ESSAY_DONE";
      essayId: string;
      prompt: string;
      /** Ustoz navbatida, hali tekshirilmagan. Eski serverda yo'q: ilova oldingi matnni ko'rsatadi */
      atTeacher?: boolean;
    };

/** none: ko'rsatilmaydi; soon: muddatga 3 kun yoki kam qoldi; due: muddati keldi (muhlat ichida); overdue: kechikkan */
export type PaymentNoticeLevel = "none" | "soon" | "due" | "overdue";

export interface TodayPayment {
  state: OfflinePayState;
  level: PaymentNoticeLevel;
  feeUzs: number | null;
  /** Qaysi sanagacha to'langan (YYYY-MM-DD) */
  coveredUntil: string | null;
  /** To'langan davr tugashiga necha kun qoldi (bugun tugasa 0); to'lanmagan bo'lsa null */
  daysLeft: number | null;
  /** Davr tugaganidan beri necha kun o'tdi; hech to'lamagan o'quvchida null */
  overdueDays: number | null;
  /** Qisman to'langan oylardan qolgan pul. Eski serverda yo'q */
  restUzs?: number;
}

/** To'lov ogohlantirishi shuncha kun qolganda chiqadi */
export const PAYMENT_SOON_DAYS = 3;

export function paymentNotice(
  p: { state: OfflinePayState; coveredUntil: string | null },
  today: string,
): Pick<TodayPayment, "level" | "daysLeft" | "overdueDays"> {
  const left = p.coveredUntil ? daysBetween(today, p.coveredUntil) : null;
  if (p.state === "PAID") return { level: left !== null && left <= PAYMENT_SOON_DAYS ? "soon" : "none", daysLeft: left, overdueDays: null };
  // Hech to'lamagan (NEW, NO_START) va bepul o'quvchida «kechikdi» deyilmaydi: ustoz to'lovni hali kiritmagan bo'lishi mumkin
  if (p.state !== "DUE" && p.state !== "DEBTOR") return { level: "none", daysLeft: null, overdueDays: null };
  return { level: p.state === "DEBTOR" ? "overdue" : "due", daysLeft: null, overdueDays: left !== null ? -left : null };
}

const MONTHS_LOC = ["Yanvarda", "Fevralda", "Martda", "Aprelda", "Mayda", "Iyunda", "Iyulda", "Avgustda", "Sentabrda", "Oktabrda", "Noyabrda", "Dekabrda"];
/** 2026-12-10 -> «10-dekabrda» */
const onDay = (ymd: string) => `${Number(ymd.slice(8, 10))}-${(MONTHS_LOC[Number(ymd.slice(5, 7)) - 1] ?? "").toLowerCase()}`;

export type PaymentNoticeInput = Pick<TodayPayment, "level" | "feeUzs" | "coveredUntil" | "daysLeft" | "restUzs">;

/** To'lov eslatmasi (o'quvchi va ota-onada bir xil gap): qancha (title) va qachongacha (sub). Hech narsa kutilmasa null */
export function paymentText(p: PaymentNoticeInput): { title: string; sub: string } | null {
  if (p.level === "none") return p.restUzs ? restText(p.restUzs) : null;
  const main = noticeText(p, p.level);
  const rest = alsoRest(p.restUzs);
  return rest ? { ...main, sub: `${main.sub}. ${rest}` } : main;
}

function noticeText(p: PaymentNoticeInput, level: Exclude<PaymentNoticeLevel, "none">): { title: string; sub: string } {
  const title = p.feeUzs ? `${formatSum(p.feeUzs)} soʻm toʻlashingiz kerak` : "Oylik toʻlovni toʻlashingiz kerak";
  const day = p.coveredUntil ? onDay(p.coveredUntil) : null;
  if (level !== "soon") {
    if (day) return { title, sub: `Toʻlov muddati ${day} tugagan` };
    return { title, sub: level === "overdue" ? "Toʻlov muddati oʻtib ketgan" : "Toʻlov muddati keldi" };
  }
  if (p.daysLeft === 0) return { title, sub: "Toʻlov muddati bugun tugaydi" };
  if (p.daysLeft === 1) return { title, sub: "Toʻlov muddati ertaga tugaydi" };
  const left = p.daysLeft ? `, ${p.daysLeft} kun qoldi` : "";
  return { title, sub: day ? `Toʻlov muddati ${day} tugaydi${left}` : `Toʻlov muddati yaqinlashdi${left}` };
}

/** O'quvchi ilovasi "Bugun" sahifasi: bitta javob (GET /me/today) */
export interface MyToday {
  /** Toshkent bo'yicha bugun (YYYY-MM-DD) */
  date: string;
  group: { name: string; schedule: string | null } | null;
  main: TodayMain;
  essay: {
    sentToday: number;
    /** Bugun yana nechta bepul AI tekshiruv; AI o'chiq bo'lsa null */
    aiLeft: number | null;
    aiDailyLimit: number;
    /** Bir martalik sinov ishlatilgan: yangi esse yuborib boʻlmaydi */
    trialUsed: boolean;
  };
  /** Oxirgi dars: keldi, baho, izoh. Guruhsiz o'quvchida null */
  lastLesson: { date: string; status: AttendanceStatusName; grade: number | null; note: string | null; reason?: AbsenceReason | null } | null;
  /** Darsga kelmasligini oldindan aytish. Guruhsizda va eski serverda yo'q */
  absence?: AbsenceAhead | null;
  /** Oxirgi natijalar (sinov va baholangan esse), eng yangisi birinchi */
  results: TodayResult[];
  /** Faqat guruh o'quvchisida */
  payment: TodayPayment | null;
  /** Oʻquvchiga ochiladigan (nashr qilingan) dars yoki test bor: "Mashq" tabi shunda chiqadi */
  hasLessons: boolean;
}

/** Ota-ona "Farzandim" tepasidagi bitta gap: bugungi (yoki oxirgi) dars */
export interface ChildLessonLine {
  /** today: bugungi dars belgilangan; upcoming: bugun dars bor, hali boshlanmagan; unmarked: dars vaqti o'tgan, davomat yo'q; last: oxirgi dars; none: ma'lumot yo'q */
  when: "today" | "upcoming" | "unmarked" | "last" | "none";
  /** Dars kuni (YYYY-MM-DD); none bo'lsa null */
  date: string | null;
  tone: "good" | "bad" | "neutral";
  /** "Darsga keldi, baho 5", "Darsga kelmadi", "Bugun dars 14:00 da" */
  text: string;
  /** Ustoz izohi (kechikdi, sababi, ...) */
  note: string | null;
  /** "Dekabrda 8 darsdan 7 tasiga kelgan"; shu oyda dars bo'lmagan bo'lsa null */
  monthText: string | null;
}

interface LessonRecord {
  date: string;
  status: AttendanceStatusName;
  grade: number | null;
  note: string | null;
}

const hhmm = (min: number) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}`;

function statusText(r: LessonRecord): Pick<ChildLessonLine, "tone" | "text"> {
  const grade = r.grade ? `, baho ${r.grade}` : "";
  if (r.status === "PRESENT") return { tone: "good", text: `Darsga keldi${grade}` };
  if (r.status === "LATE") return { tone: "good", text: `Darsga kechikib keldi${grade}` };
  if (r.status === "EXCUSED") return { tone: "neutral", text: "Darsga sababli kelmadi" };
  return { tone: "bad", text: "Darsga kelmadi" };
}

function monthText(records: LessonRecord[], today: string): string | null {
  // Sababli kelmagan kun hisobga kirmaydi (30 kunlik hisob bilan bir xil qoida)
  const month = records.filter((r) => r.date.slice(0, 7) === today.slice(0, 7) && r.status !== "EXCUSED");
  if (!month.length) return null;
  const came = month.filter((r) => r.status === "PRESENT" || r.status === "LATE").length;
  const name = MONTHS_LOC[Number(today.slice(5, 7)) - 1];
  if (came === month.length) return `${name} ${month.length} ta darsning hammasiga kelgan`;
  return `${name} ${month.length} ta darsdan ${came} tasiga kelgan`;
}

/**
 * Ota-onaga bitta gap. records — eng yangisi birinchi; today — Toshkent sanasi; nowMin — Toshkent bo'yicha kun boshidan daqiqa.
 * Bugun belgi bo'lmasa jadvalga qaraladi; jadvaldan kun tushunilmasa oxirgi dars aytiladi (taxmin qilinmaydi)
 */
export function childLessonLine(records: LessonRecord[], schedule: string | null, today: string, nowMin: number): ChildLessonLine {
  const base = { note: null, monthText: monthText(records, today) };
  const rec = records.find((r) => r.date === today);
  if (rec) return { ...base, when: "today", date: today, ...statusText(rec), note: rec.note };
  const s = parseSchedule(schedule);
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
  if (s.days?.includes(weekday)) {
    if (s.minutes !== null && nowMin < s.minutes) return { ...base, when: "upcoming", date: today, tone: "neutral", text: `Bugun dars ${hhmm(s.minutes)} da` };
    return { ...base, when: "unmarked", date: today, tone: "neutral", text: "Bugungi dars davomati hali belgilanmagan" };
  }
  const last = records[0];
  if (!last) return { ...base, when: "none", date: null, tone: "neutral", text: "Hali dars belgilanmagan" };
  const st = statusText(last);
  return { ...base, when: "last", date: last.date, tone: st.tone, text: `Oxirgi ${st.text.charAt(0).toLowerCase()}${st.text.slice(1)}`, note: last.note };
}
