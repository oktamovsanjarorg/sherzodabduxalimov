import type { AbsenceAhead, AbsenceReason } from "./absence";
import type { AttendanceStatusName } from "./attendance-types";
import type { PaidPeriod } from "./billing-types";
import type { MyExternalResult } from "./external-types";
import type { ChildLessonLine, PaymentNoticeLevel } from "./today-types";

/** Ota-ona: farzandlar ro'yxati (yengil) */
export interface ChildView {
  /** StudentProfile id: GET /me/children/:id */
  id: string;
  name: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  groupName: string | null;
  /** Guruhi yo'q, obunaga to'lagan (student-state.ts). Guruhsiz o'quvchi online emas */
  online: boolean;
}

/** Farzand ismi ostidagi yozuv */
export const childPlace = (c: Pick<ChildView, "groupName" | "online">) => (c.groupName ? `${c.groupName} guruhi` : c.online ? "Online oʻquvchi" : "Guruhsiz");

export interface ChildAttendanceRecord {
  date: string;
  status: AttendanceStatusName;
  grade: number | null;
  note: string | null;
  /** Kelmagan kunning sababi. Eski serverda yo'q */
  reason?: AbsenceReason | null;
}

/** Esse natijasi. source "ai": AI taxmini, ustoz hali ko'rmagan (yakuniy baho emas) */
export interface ChildEssay {
  id: string;
  source: "teacher" | "ai";
  /** essay — bot/guruh essesi; test — offline test ichidagi yozma ish */
  kind: "essay" | "test";
  title: string;
  score: number;
  max: number;
  date: string;
  comment: string | null;
  bands: { label: string; score: number; max: number; comment: string | null }[];
  /** test bo'lsa: natija sahifasi (/external/:id) */
  resultId: string | null;
}

export interface ChildPayments {
  /** Offline guruh o'quvchisi */
  offline: {
    /** 0 — bepul o'qiydi */
    feeUzs: number | null;
    /** Qaysi sanagacha to'langan (YYYY-MM-DD) */
    coveredUntil: string | null;
    /** To'lov kechikkan kunlar: oldingi davri tugab, muhlat ham o'tgan bo'lsa */
    overdueDays: number | null;
    /** O'quvchining o'z ilovasidagi bilan bir xil hisob: due — muddati tugagan, muhlat ichida; overdue — kechikkan. Hech to'lamagan bo'lsa none */
    level: PaymentNoticeLevel;
    /** Qisman to'langan oylardan qolgan pul (o'quvchi ilovasidagi bilan bir xil). Eski serverda yo'q */
    restUzs?: number;
    /** To'langan davrlar, eng yangisi birinchi */
    history: PaidPeriod[];
  } | null;
  /** Online obuna */
  subscription: { planName: string; endsAt: string } | null;
}

export interface ChildDetail {
  id: string;
  name: string;
  groupName: string | null;
  online: boolean;
  schedule: string | null;
  /** Tepadagi bitta gap: bugungi (yoki oxirgi) dars */
  lesson: ChildLessonLine;
  attendance: {
    /** Oxirgi 30 kun */
    month: { came: number; total: number; late: number; absent: number; avgGrade: number | null };
    records: ChildAttendanceRecord[];
  };
  tests: MyExternalResult[];
  /** Topshirilgan, lekin ustoz hali e'lon qilmagan testlar (natijasiz) */
  pendingTests: { id: string; title: string; takenAt: string | null }[];
  essays: ChildEssay[];
  payments: ChildPayments;
  /** Darsga kelmasligini oldindan aytish. Guruhsizda va eski serverda yo'q */
  absence?: AbsenceAhead | null;
  highlights: ChildHighlight[];
}

export interface ChildHighlight {
  tone: "good" | "warn" | "bad";
  text: string;
}

/** Bugundan necha kun oldin: YYYY-MM-DD (UTC, sana ustunlari bilan bir xil) */
const daysAgo = (today: string, n: number) => new Date(Date.parse(`${today}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);

/**
 * Ota-ona uchun eng muhim 3 belgi: ketma-ket kelmaganlik, to'lov kechikishi, test natijasi o'zgarishi.
 * Qoida asosida (AI emas): faqat aniq ma'lumotdan. records va tests — eng yangisi birinchi
 */
export function childHighlights(d: Pick<ChildDetail, "attendance" | "tests" | "payments" | "essays">, today: string): ChildHighlight[] {
  const out: ChildHighlight[] = [];
  const recs = d.attendance.records;
  let absentRow = 0;
  for (const r of recs) {
    if (r.status !== "ABSENT") break;
    absentRow++;
  }
  // Bittasining sababi aytilgan bo'lsa ham «sababsiz» deyilmaydi
  const told = recs.slice(0, absentRow).some((r) => r.reason);
  if (absentRow >= 2) out.push({ tone: "bad", text: `Oxirgi ${absentRow} darsga ${told ? "" : "sababsiz "}kelmadi` });
  else if (absentRow === 1 && recs[0] && recs[0].date >= daysAgo(today, 7)) out.push({ tone: "warn", text: "Oxirgi darsga kelmadi" });
  const late = recs.slice(0, 5).filter((r) => r.status === "LATE").length;
  if (late >= 3) out.push({ tone: "warn", text: `Oxirgi 5 darsning ${late} tasiga kechikib keldi` });

  const overdue = d.payments.offline?.overdueDays;
  if (overdue && overdue > 0) out.push({ tone: overdue > 7 ? "bad" : "warn", text: `Toʻlov ${overdue} kun kechikmoqda` });

  const [last, prev] = d.tests;
  if (last && prev) {
    const diff = Math.round(last.percent - prev.percent);
    if (diff >= 10) out.push({ tone: "good", text: `Oxirgi test natijasi oldingisidan ${diff}% yuqori` });
    if (diff <= -10) out.push({ tone: "warn", text: `Oxirgi test natijasi oldingisidan ${-diff}% past` });
  }
  if (last && last.rank <= 3 && last.participants >= 5) out.push({ tone: "good", text: `«${last.title}» testida ${last.rank}-oʻrin` });

  const m = d.attendance.month;
  if (!out.some((h) => h.tone === "bad") && m.total >= 4 && m.came === m.total && m.late === 0)
    out.push({ tone: "good", text: "Soʻnggi 30 kunda birorta darsni qoldirmadi" });
  return out.slice(0, 3);
}
