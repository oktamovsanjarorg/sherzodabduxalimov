import type { PayRest } from "./pay-rest";
import { z } from "zod";
import type { AbsenceReason } from "./absence";
import type { AttendanceStatusName } from "./attendance-types";
import type { PaymentStatusName } from "./billing-types";
import type { OfflinePayState } from "./offline-status";
import type { StudentDebt } from "./student-card";
import type { StudentState } from "./student-state";
import { type ContactRelation, MAX_CONTACTS, studentContactInput } from "./student-contacts";

// ===================== O'quvchilar (admin: hammasi bitta joyda) =====================

export interface RosterRow {
  studentId: string;
  userId: string;
  name: string;
  username: string | null;
  phone: string | null;
  group: { id: string; name: string } | null;
  /** Guruhda, online, guruhsiz yoki hali ko'rib chiqilmagan (student-state.ts) */
  state: StudentState;
  /** Botga kirganmi (Telegram hisobi bog'langan) */
  telegramLinked: boolean;
  /** contacts: ustoz qo'lda kiritgan raqamlar soni (botga ulanish emas) */
  parents: { approved: number; pending: number; contacts: number };
  /** Oxirgi obunasi tugaydigan (yoki tugagan) payt. Faqat egaga */
  subscriptionEndsAt: string | null;
  /** Offline to'lov holati bugun (faqat egaga; guruhsizlarda null) */
  payState: OfflinePayState | null;
  /** Oxirgi 30 kun davomati */
  attendance30: { present: number; absent: number; total: number };
  /** Botga yoki ilovaga oxirgi kirgan payt (qaysi biri keyin bo'lsa) */
  lastActiveAt: string | null;
  /** O'qishni boshlagan sana (YYYY-MM-DD): birinchi to'lov davri shundan boshlanadi */
  startedOn: string | null;
  /** AUTO — obuna/guruh bo'yicha; FREE — ustoz bepul ochgan; CLOSED — ustoz yopgan */
  accessMode: "AUTO" | "FREE" | "CLOSED";
  /** Pullik kontent hozir ochiqmi (rejim, obuna va guruh hisobga olingan) */
  hasAccess: boolean;
  blocked: boolean;
}

export interface StudentContactView {
  relation: ContactRelation;
  name: string | null;
  phone: string;
}
export interface StudentInfo {
  birthDate: string | null;
  school: string | null;
  address: string | null;
  note: string | null;
  contacts: StudentContactView[];
}

/** Ilovadagi to'lov: chek yoki qo'lda yozilgan obuna */
export interface StudentAppPayment {
  id: string;
  title: string;
  kind: "PLAN" | "GROUP" | "ESSAY";
  amountUzs: number;
  status: PaymentStatusName;
  /** Bekor qilingan bo'lsa sababi */
  revoked: string | null;
  createdAt: string;
}

export interface StudentDetail extends RosterRow {
  createdAt: string;
  blockedReason: string | null;
  /** Guruh havolasidan kelgan, hali ko'rib chiqilmagan: qaysi guruhga taklif qilingan */
  invitedGroup: { id: string; name: string } | null;
  /** Qo'lda kiritilgan va hali botga kirmagan o'quvchi uchun shaxsiy havola */
  inviteUrl: string | null;
  /** Ota-onaga yuboriladigan havola */
  parentInviteUrl: string;
  parentList: { id: string; name: string; phone: string | null; relation: string | null; status: "PENDING" | "APPROVED" | "REJECTED" }[];
  /** Ustoz kiritgan qo'shimcha ma'lumot va yaqinlarining raqamlari: faqat xodimlarga */
  info: StudentInfo;
  attendance: {
    counts: Record<AttendanceStatusName, number>;
    recent: {
      date: string;
      status: AttendanceStatusName;
      grade: number | null;
      note: string | null;
      reason?: AbsenceReason | null;
      groupName: string | null;
    }[];
  };
  /** Faqat egaga (yordamchiga null) */
  billing: {
    /** paymentMonth: to'lovning o'z oyi (bekor qilish shu bilan); period: "05.11 – 04.12" */
    offlineMonths: {
      month: string;
      paid: boolean;
      amountUzs: number | null;
      note: string | null;
      paymentMonth: string | null;
      period: string | null;
      /** Oyning bir qismi to'lanmagan bo'lsa qolgani */
      rest: PayRest | null;
    }[];
    /** Guruhning oylik summasi (kiritilmagan bo'lsa null: to'lovda summani yozish kerak) */
    groupFeeUzs: number | null;
    /** O'quvchining o'z narxi: null — guruhniki, 0 — bepul */
    ownFeeUzs: number | null;
    /** To'lashi kerak bo'lgan pul (guruh o'quvchisi, muddati o'tgan bo'lsa) */
    debt: StudentDebt | null;
    subscription: { planName: string; endsAt: string } | null;
    payments: StudentAppPayment[];
    /** Ustoz bekor qilgan guruh to'lovlari (oxirgilari): yozuv Korzinkada, iz shu yerda qoladi */
    cancelledMonths: { month: string; amountUzs: number; at: string }[];
  } | null;
  /** Offline test natijalari (CSV orqali import qilingan) */
  externalResults: import("./external-types").MyExternalResult[];
  /** Qachon botga ulangan, botga va ilovaga oxirgi kirgan, qaysi darslarni qachon ochgan */
  activity: {
    botJoinedAt: string | null;
    lastBotAt: string | null;
    lastAppAt: string | null;
    lessons: { lessonId: string; title: string; topicTitle: string; openedAt: string; completedAt: string | null }[];
  };
  stats: {
    lessonsCompleted: number;
    testsTaken: number;
    averagePercent: number | null;
    recentAttempts: { id: string; title: string; type: "TOPIC" | "MOCK"; percent: number; score: number; maxScore: number; finishedAt: string }[];
    essays: { id: string; prompt: string; mode: "AI" | "TEACHER"; status: string; score: number | null; createdAt: string }[];
  };
}

const phone = z
  .string()
  .trim()
  .max(30)
  .nullish()
  .transform((v) => v || null);

export const studentCreateInput = z.object({
  firstName: z.string().trim().min(2, "Ismini yozing").max(60),
  lastName: z
    .string()
    .trim()
    .max(60)
    .nullish()
    .transform((v) => v || null),
  phone,
  groupId: z
    .string()
    .nullish()
    .transform((v) => v || null),
  /** O'qishni boshlagan sana (YYYY-MM-DD). Bo'sh qoldirilsa: bugun */
  startedOn: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Sana notoʻgʻri")
    .nullish()
    .transform((v) => v || null),
});
export type StudentUpdateInput = Partial<z.infer<typeof studentCreateInput>>;

export const studentUpdateInput = studentCreateInput.partial();

/** Yangi o'quvchi: ota-ona raqami ham birga yozilishi mumkin */
export const studentNewInput = studentCreateInput.extend({ contacts: z.array(studentContactInput).max(MAX_CONTACTS).default([]) });
export type StudentNewInput = z.infer<typeof studentNewInput>;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => v || null);

/** Qo'shimcha ma'lumot: har safar to'liq yuboriladi (raqamlar ro'yxati ham almashtiriladi) */
export const studentInfoInput = z.object({
  birthDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Sana notoʻgʻri")
    .refine((v) => !Number.isNaN(Date.parse(v)) && v >= "1940-01-01" && Date.parse(v) < Date.now(), "Tugʻilgan sana notoʻgʻri")
    .nullish()
    .transform((v) => v || null),
  school: optionalText(120),
  address: optionalText(200),
  note: optionalText(1000),
  contacts: z.array(studentContactInput).max(MAX_CONTACTS, `Koʻpi bilan ${MAX_CONTACTS} ta raqam`),
});
export type StudentInfoInput = z.infer<typeof studentInfoInput>;

const realName = (message: string) =>
  z
    .string()
    .trim()
    // NFKC: «𝐘𝐚𝐬𝐦𝐢𝐧𝐚» kabi bezakli harflar oddiy «Yasmina» bo'ladi (qidiruv va moslashtirish ishlashi uchun)
    .transform((v) => v.normalize("NFKC").replace(/\s+/g, " "))
    .pipe(
      z
        .string()
        .min(2, message)
        .max(60)
        .regex(/^[\p{L}\p{M}'’‘ʻʼ`\- ]+$/u, "Faqat harflar bilan yozing"),
    );

/** O'quvchi ilovada o'zi yozadigan ism-familiya */
export const studentNameInput = z.object({ firstName: realName("Ismingizni yozing"), lastName: realName("Familiyangizni yozing") });
export type StudentNameInput = z.infer<typeof studentNameInput>;

/** Ro'yxatni bir yo'la kiritish: har qatorda "Ism Familiya, telefon" */
export const studentBulkInput = z.object({
  groupId: z
    .string()
    .nullish()
    .transform((v) => v || null),
  text: z.string().max(20_000),
});

/** "Aziz Karimov, 90 123 45 67" -> { firstName, lastName, phone }. Ikkinchi raqam bo'lsa, u ota-onasiniki */
export function parseStudentLine(line: string): {
  firstName: string;
  lastName: string | null;
  phone: string | null;
  parentPhone?: string;
} | null {
  const t = line.replace(/^\s*\d+[.)]\s*/, "").trim(); // "1. Aziz ..." raqamlarini olib tashlash
  if (!t) return null;
  const phones = [...t.matchAll(/\+?\d[\d ()-]{6,}\d/g)].map((m) => m[0]);
  const name = phones
    .reduce((s, p) => s.replace(p, " "), t)
    .replace(/[,;\t|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (name.length < 2) return null;
  const [firstName = "", ...rest] = name.split(" ");
  return { firstName, lastName: rest.join(" ") || null, phone: phones[0] ?? null, ...(phones[1] ? { parentPhone: phones[1] } : {}) };
}

/** O'zbekiston raqami: "90 123 45 67" -> "+998901234567" */
export function normUzPhone(p: string | null | undefined): string | null {
  const d = (p ?? "").replace(/\D/g, "");
  if (!d) return null;
  if (d.length === 9) return `+998${d}`;
  if (d.length === 12 && d.startsWith("998")) return `+${d}`;
  return `+${d}`;
}

export const studentAccessInput = z.object({ mode: z.enum(["AUTO", "FREE", "CLOSED"]) });
export const studentBlockInput = z.object({
  blocked: z.boolean(),
  reason: z
    .string()
    .trim()
    .max(300)
    .nullish()
    .transform((v) => v || null),
});

/** Ko'rib chiqish bo'limi: faol (oxirgi 30 kun), eski so'rovlar, arxiv */
export type InboxView = "active" | "old" | "archive";

/** Yangi kirganlar: rows tanlangan bo'limdagi eng ko'pi 300 ta, total — faol (navbatdagi) soni, counts — har bir bo'lim soni */
export interface NewcomersResult {
  total: number;
  counts: Record<InboxView, number>;
  rows: NewcomerRow[];
}

/** Ommaviy amal: guruhga qo'shish, guruhsiz qoldirish, arxivga olish, arxivdan qaytarish, rad etish (bloklash) */
export const studentReviewBulkInput = z.object({
  ids: z.array(z.string().min(1)).min(1).max(200),
  // "online": eski ochiq qolgan panel "none" o'rniga shuni yuboradi
  action: z.enum(["group", "none", "archive", "restore", "reject", "online"]),
  groupId: z.string().min(1).nullish(),
});
export type StudentReviewBulkInput = z.infer<typeof studentReviewBulkInput>;

/** Nega mos deb topildi: ustozga aynan shu yoziladi */
export type MergeReason = "PHONE" | "NAME" | "SIMILAR_NAME";
export const MERGE_REASON_LABELS: Record<MergeReason, string> = { PHONE: "Telefoni bir xil", NAME: "Ismi bir xil", SIMILAR_NAME: "Ismi oʻxshash" };

/** Yangi kirgan o'quvchi qo'shilishi mumkin bo'lgan yozuv */
export interface MergeTarget {
  studentId: string;
  name: string;
  groupName: string | null;
  reasons: MergeReason[];
  hasAttendance: boolean;
  /** To'lov yozuvi bormi: faqat to'lovlarni ko'ra oladiganga, boshqaga false */
  hasPayments: boolean;
}

/** Botdan o'zi kirgan, ustoz hali ko'rib chiqmagan o'quvchi */
export interface NewcomerRow {
  studentId: string;
  userId: string;
  name: string;
  username: string | null;
  phone: string | null;
  photoUrl: string | null;
  createdAt: string;
  /** Oxirgi faollik: kirgan yoki botni/ilovani oxirgi ochgan payt */
  lastSeenAt: string;
  /** Arxivga olingan payt (arxiv bo'limida) */
  archivedAt: string | null;
  /** Botga kirgan boshqa hisoblar: telefoni yoki ismi bir xil (ikkinchi Telegram hisobi bo'lishi mumkin). Birlashtirish: mergeStudent */
  duplicateOf: MergeTarget[];
  /** Ota-ona ulash so'rovi bor-yo'qligi */
  parentStatus: "NONE" | "PENDING" | "APPROVED";
  /** Qaysi guruhning havolasidan kelgan: «Guruhga qo'shish»da shu guruh birinchi turadi */
  invitedGroup: { id: string; name: string } | null;
  /** Ilovada nimadir qilganmi (dars, test, esse) */
  activity: { lessons: number; tests: number; essays: number };
  /** Ism-familiyasini o'zi yozganmi. Yo'q bo'lsa, name Telegram'dagi ism */
  nameConfirmed: boolean;
  /** Ustoz kiritgan, Telegram'ga ulanmagan o'quvchilardan ismi mos kelganlar. Birlashtirish: linkStudent */
  matches: MergeTarget[];
}

/**
 * Bitta o'quvchi ikki marta: botdagi (tasdiqlangan) hisob va ustoz qo'lda kiritgan, botga ulanmagan yozuv.
 * Birlashtirilganda qo'lda kiritilgan yozuvdagi ism, guruh, davomat va to'lovlar botdagi hisobga o'tadi.
 */
export interface DuplicateRow {
  student: { id: string; name: string; username: string | null; phone: string | null; groupName: string | null; parentStatus: "NONE" | "PENDING" | "APPROVED" };
  placeholder: { id: string; name: string; groupName: string | null; attendance: number };
}

/** Botga kirgan har bir kishi va qo'lda kiritilgan o'quvchilar (xodimlarsiz) */
export interface AdminUserRow {
  userId: string;
  studentId: string | null;
  name: string;
  username: string | null;
  phone: string | null;
  role: "STUDENT" | "PARENT";
  telegramLinked: boolean;
  group: { id: string; name: string } | null;
  /** O'quvchining holati (student-state.ts); ota-onada null */
  state: StudentState | null;
  /** Ota-ona uchun: ulangan farzandlari */
  children: string[];
  /** children bilan bir xil tartibda: farzandining o'quvchi id'si */
  childIds: string[];
  /** O'quvchi to'liq foydalana oladimi */
  full: boolean;
  /** To'liq ochilishi uchun nima kutilmoqda. PAYMENT faqat egaga ko'rinadi */
  waiting: ("TEACHER" | "PARENT" | "PAYMENT")[];
  /** Faqat egaga; yordamchida null */
  paid: boolean | null;
  blocked: boolean;
  firstSeenAt: string;
}
