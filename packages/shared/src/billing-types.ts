import { z } from "zod";
import { MONTHS_UZ } from "./format";
import type { OfflinePayState, PaymentPromise } from "./offline-status";
import type { PartialMonth } from "./pay-rest";
import { YMD_RE } from "./period";
import type { TodayPayment } from "./today-types";

// ===================== To'lov va obuna =====================

/** Chek rasmi hajmi chegarasi (klient rasmni siqib yuboradi, odatda 200–500 KB) */
export const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;

export type PaymentStatusName = "PENDING" | "APPROVED" | "REJECTED";
export type PaymentMethodName = "MANUAL" | "CLICK" | "PAYME";

export interface PlanView {
  id: string;
  name: string;
  priceUzs: number;
  durationDays: number;
  description: string | null;
}

export interface BillingCard {
  number: string;
  holder: string;
  /** Qo'shimcha ko'rsatma (masalan: "Izohga ismingizni yozing") */
  note: string | null;
}

export interface MyPayment {
  id: string;
  planName: string;
  amountUzs: number;
  status: PaymentStatusName;
  reviewNote: string | null;
  createdAt: string;
  /** Guruh oylik toʻlovi cheki. Eski serverda yoʻq */
  isGroupFee?: boolean;
}

export interface BillingView {
  plans: PlanView[];
  /** Ustoz karta rekvizitlarini kiritmagan bo'lsa null */
  card: BillingCard | null;
  subscription: { planName: string; endsAt: string } | null;
  pending: MyPayment | null;
  /** Obuna uchun oxirgi chek rad etilgan (yoki toʻlov bekor qilingan) boʻlsa. Eski serverda yoʻq */
  rejected?: MyPayment | null;
  history: MyPayment[];
  /** Offline guruh a'zosi bo'lsa: obuna kerak emas, oylik to'lov holati */
  offline: MyOfflineBilling | null;
}

export interface AdminPayment {
  id: string;
  student: { id: string; name: string; username: string | null; phone: string | null };
  /** Obuna to'lovi bo'lsa tarif, esse tekshiruvi bo'lsa esse */
  plan: { id: string; name: string; durationDays: number } | null;
  essay: { id: string; prompt: string } | null;
  /** Offline guruh oylik to'lovi cheki (F-02) */
  isGroupFee: boolean;
  method: PaymentMethodName;
  amountUzs: number;
  status: PaymentStatusName;
  payerNote: string | null;
  hasReceipt: boolean;
  reviewNote: string | null;
  reviewedBy: string | null;
  createdAt: string;
  updatedAt: string;
  /** Tasdiqlangan bo'lsa: berilgan obuna muddati */
  subscription: { startsAt: string; endsAt: string } | null;
  /** O'quvchining hozirgi faol obunasi (tasdiqlansa shu sanadan uzaytiriladi) */
  activeUntil: string | null;
}

export interface AdminSubscriptions {
  active: AdminSubscription[];
  /** So'nggi 30 kunda tugagan va uzaytirilmagan */
  lapsed: AdminSubscription[];
}

export interface AdminSubscription {
  id: string;
  /** studentId: o'quvchi kartasi (id — foydalanuvchi) */
  student: { id: string; studentId: string | null; name: string; username: string | null; phone: string | null };
  planName: string;
  startsAt: string;
  endsAt: string;
  status: "ACTIVE" | "EXPIRED" | "CANCELLED";
  method: PaymentMethodName | null;
  /** Haqiqiy chek bilan ochilgan: bekor qilganda puli ham bekor bo'ladimi, so'raladi */
  asksMoney: boolean;
}

export interface AdminPlan extends PlanView {
  isActive: boolean;
  sortOrder: number;
  activeSubscribers: number;
}

export const planInput = z.object({
  name: z.string().trim().min(2, "Nomi kamida 2 harf").max(80),
  priceUzs: z.coerce.number().int().min(1000, "Narx kamida 1 000 soʻm").max(100_000_000),
  durationDays: z.coerce.number().int().min(1).max(730),
  description: z.string().trim().max(300).nullable().default(null),
  sortOrder: z.coerce.number().int().default(0),
  isActive: z.boolean().default(true),
});
export type PlanInput = z.infer<typeof planInput>;

export const billingSettingsInput = z.object({
  // Bo'shliqlar olib tashlanadi: 16 xonali karta raqami (Uzcard/Humo/Visa)
  number: z
    .string()
    .transform((s) => s.replace(/\D/g, ""))
    .refine((s) => s.length === 16, "Karta raqami 16 ta raqamdan iborat boʻlishi kerak"),
  holder: z.string().trim().min(3, "Karta egasining ismini kiriting").max(80),
  note: z.string().trim().max(300).nullable().default(null),
});
export type BillingSettingsInput = z.infer<typeof billingSettingsInput>;

/** Ustoz tasdiqlangan to'lovni bekor qilgani: yozuv o'chmaydi, REJECTED va izohi shundan boshlanadi */
const REVOKED = "Bekor qilindi: ";
export const DEFAULT_REVOKE_REASON = "Xato bosildi";
export const revokeNote = (reason: string) => `${REVOKED}${reason}`;
/** Bekor qilish sababi; to'lov bekor qilinmagan (chek rad etilgan yoki kutilmoqda) bo'lsa null */
export const revokedReason = (p: { status: PaymentStatusName; reviewNote: string | null }) =>
  p.status === "REJECTED" && p.reviewNote?.startsWith(REVOKED) ? p.reviewNote.slice(REVOKED.length) : null;

/** Bekor qilishda sabab shart emas */
export const paymentRevokeInput = z.object({
  reason: z
    .string()
    .trim()
    .max(300)
    .nullish()
    .transform((s) => s || DEFAULT_REVOKE_REASON),
});
/** money: obuna haqiqiy chek bilan ochilgan bo'lsa, puli ham bekor qilinsinmi. Qo'lda yozilgan pul doim birga bekor bo'ladi */
export const subscriptionCancelInput = z.object({ money: z.boolean().default(false) });

export const paymentRejectInput = z.object({ reason: z.string().trim().min(3, "Sababini yozing").max(300) });

export const grantSubscriptionInput = z.object({
  userId: z.string().min(1),
  planId: z.string().min(1),
  /** Naqd to'lov va h.k. uchun izoh */
  note: z.string().trim().max(300).nullable().default(null),
});

/** "8600 1234 5678 9012" */
export const formatCard = (n: string) => n.replace(/\D/g, "").replace(/(\d{4})(?=\d)/g, "$1 ");
/** 150000 -> "150 000" */
export const formatSum = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");

/** Davomiylik: 45 soniya · 10 daqiqa · 3 soat · 1 soat 30 daqiqa. Ilova va admin panelda bir xil */
export function formatDuration(sec: number | null | undefined): string | null {
  if (!sec) return null;
  if (sec < 60) return `${Math.round(sec)} soniya`;
  const m = Math.round(sec / 60);
  if (m < 60) return `${m} daqiqa`;
  return `${Math.floor(m / 60)} soat${m % 60 ? ` ${m % 60} daqiqa` : ""}`;
}

/** Ball: 0,1 aniqlikda, o'nlik vergul bilan (17,5). Ilova, admin panel va bot xabarlarida bir xil */
export const formatScore = (n: number) => String(Math.round(n * 10) / 10).replace(".", ",");

// ===================== Offline guruh to'lovlari =====================

export const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
/** "2026-11" -> "noyabr 2026" */
export const monthLabel = (m: string) => `${MONTHS_UZ[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
/** Toshkent vaqti bo'yicha joriy oy: "2026-11" */
export const currentMonth = (now = new Date()) => new Date(now.getTime() + 5 * 3600_000).toISOString().slice(0, 7);

export interface OfflineLedgerRow {
  studentId: string;
  /** false: shu guruhda to'lagan, hozir unda emas (boshqa guruhga o'tgan yoki ketgan) */
  inGroup: boolean;
  name: string;
  username: string | null;
  phone: string | null;
  /** Xabar yuboriladigan (tasdiqlangan) ota-onalar soni */
  approvedParents: number;
  paid: {
    amountUzs: number;
    note: string | null;
    paidAt: string;
    markedBy: string | null;
    /** To'lovning o'z oyi (bekor qilish shu bilan). Davr boshqa oydan boshlangan bo'lishi mumkin */
    month: string;
    periodStart: string;
    periodEnd: string;
    /** To'lov qabul qilingan kun */
    paidOn: string;
    /** To'lov davr boshidan necha kun keyin qilingan (0: o'z vaqtida) */
    lateDays: number;
    /** Bo'lib berilgan bo'lsa har bir pul (eskisi birinchi). Bitta bo'lsa ham bitta qator; amountUzs — jami */
    parts: { amountUzs: number; paidOn: string }[];
  } | null;
  /** Bir qismi to'langan oylar, eng eskisi birinchi */
  partials: PartialMonth[];
  /** Oxirgi to'langan davr qaysi sanagacha (YYYY-MM-DD); hech to'lamagan bo'lsa null */
  coveredUntil: string | null;
  /** Davr tugaganiga necha kun bo'ldi (qarzdor bo'lsa); to'lagan yoki hech to'lamagan bo'lsa null */
  overdueDays: number | null;
  /** Keyingi to'lov davri boshlanishi: oxirgi davrdan keyingi kun, bo'lmasa o'qishni boshlagan sana, u ham bo'lmasa bugun */
  nextPeriodStart: string;
  /** O'qishni boshlagan sana (YYYY-MM-DD) */
  startedOn: string | null;
  /** To'lov holati va to'lov kunidan beri o'tgan kun (offlinePayState) */
  state: OfflinePayState;
  days: number;
  /** Amaldagi oylik narx; ownFeeUzs: faqat shu o'quvchiga yozilgani (0 — bepul) */
  feeUzs: number | null;
  ownFeeUzs: number | null;
  /** Kelgan birinchi va oxirgi darsi (davomat bo'yicha) */
  firstLesson: string | null;
  lastLesson: string | null;
  /** To'lashga va'da bergan kuni. Faqat joriy oyda va to'lanmagan bo'lsa */
  promise: PaymentPromise | null;
}

/** Arxivdagi o'quvchi (ketgan yoki o'qishni tugatgan): guruhdan chiqqan, qaytarish mumkin */
export interface FinishedStudent {
  studentId: string;
  name: string;
  username: string | null;
  phone: string | null;
  /** Oxirgi guruhi (o'chirilgan bo'lsa nomi null) */
  groupId: string | null;
  groupName: string | null;
  finishedAt: string;
}

export interface OfflineLedger {
  /** monthlyFeeUzs: amaldagi narx (guruhniki, bo'lmasa umumiy oylik tarif); ownFeeUzs: faqat shu guruhga yozilgan */
  group: { id: string; name: string; monthlyFeeUzs: number | null; ownFeeUzs: number | null; defaultFeeUzs: number | null };
  month: string;
  rows: OfflineLedgerRow[];
  /** waiting: yangi va muddati kelganlar (muhlat ichida). Pul yig'indisi bu yerda emas: MonthIncome */
  totals: { students: number; paid: number; partial: number; debtors: number; waiting: number; free: number; noStart: number };
  /** Shu oy uchun qarzdorlarga oxirgi eslatma qachon yuborilgan */
  lastReminderAt: string | null;
}

/**
 * To'lov kiritish. Davr boshi berilsa: davr boshi–oxiri va to'lov sanasi (ular bo'lmasa, defoltlar qo'yiladi).
 * Berilmasa, `month` oyining o'zi davr bo'ladi (eski usul).
 */
export const offlinePaymentInput = z
  .object({
    studentId: z.string().min(1),
    month: z.string().regex(MONTH_RE, "Oy YYYY-MM koʻrinishida boʻlishi kerak").optional(),
    periodStart: z.string().regex(YMD_RE, "Sana YYYY-MM-DD koʻrinishida boʻlishi kerak").optional(),
    periodEnd: z.string().regex(YMD_RE, "Sana YYYY-MM-DD koʻrinishida boʻlishi kerak").optional(),
    paidOn: z.string().regex(YMD_RE, "Sana YYYY-MM-DD koʻrinishida boʻlishi kerak").optional(),
    amountUzs: z.coerce.number().int().min(0).max(100_000_000).optional(),
    note: z.string().trim().max(300).nullable().default(null),
    /** Chegirma: narxdan kam bo'lsa ham qarz yozilmaydi. Berilmasa izohdan («Chegirma, ...») aniqlanadi */
    discount: z.boolean().optional(),
    /** Ustoz «Toʻgʻrimi?» savoliga «Ha» degan: juda kichik summa ham qabul qilinadi */
    confirmed: z.boolean().optional(),
  })
  .refine((d) => d.month || d.periodStart, { message: "Oy yoki davr boshini yozing" })
  // 1-999 so'm — deyarli doim xato (prod'da «1 so'm» yozuvlari bo'lgan): ustoz tasdiqlamasa qabul qilinmaydi
  .refine((d) => d.confirmed || d.amountUzs === undefined || d.amountUzs === 0 || d.amountUzs >= 1000, {
    message: "Summa juda kichik: soʻmda toʻliq yozing (masalan, 500 000)",
  });

const studentMonth = { studentId: z.string().min(1), month: z.string().regex(MONTH_RE, "Oy YYYY-MM koʻrinishida boʻlishi kerak") };

/** Qisman to'langan oyning qolgan puli */
export const offlineRestInput = z.object({
  ...studentMonth,
  amountUzs: z.number().int().min(1000, "Summa juda kichik: soʻmda toʻliq yozing (masalan, 200 000)").max(100_000_000),
  paidOn: z.string().regex(YMD_RE, "Sana YYYY-MM-DD koʻrinishida boʻlishi kerak").optional(),
  note: z.string().trim().max(300).nullable().default(null),
  /** Ochilgan oynaning kaliti: tugma ikki marta bosilsa pul bir marta yoziladi */
  key: z.string().min(8).max(80),
});
export type OfflineRestInput = z.input<typeof offlineRestInput>;

/** ASK: «Chegirma edi» qaytarildi, eski yozuv yana «aytilmagan» holatiga o'tadi */
export const offlineRestKindInput = z.object({ ...studentMonth, kind: z.enum(["WAIT", "DISCOUNT", "ASK"]) });
export type OfflineRestKindInput = z.input<typeof offlineRestKindInput>;

export const groupFeeInput = z.object({ monthlyFeeUzs: z.coerce.number().int().min(0).max(100_000_000).nullable() });

/** Bitta o'quvchining narxi: null — guruhniki, 0 — bepul, boshqasi — chegirma narxi */
export const studentFeeInput = z.object({
  feeUzs: z
    .number()
    .int()
    .min(0)
    .max(100_000_000)
    .nullable()
    .refine((n) => !n || n >= 1000, "Summa juda kichik: soʻmda toʻliq yozing. Bepul boʻlsa, «Bepul»ni tanlang"),
});

/** Eslatma: faqat tanlangan qarzdorlarga (studentIds berilmasa, guruhning hamma qarzdoriga) */
export const remindInput = z.object({ groupId: z.string().min(1), studentIds: z.array(z.string()).max(500).optional() });

/** O'quvchi o'zining offline to'lov holatini ko'radi */
export interface MyOfflineBilling {
  groupName: string;
  /** 0 — bepul o'qiydi (months bo'sh) */
  monthlyFeeUzs: number | null;
  months: { month: string; paid: boolean; amountUzs: number | null }[];
  /** Yuborilgan, hali tekshirilmagan chek (F-02) */
  pending: MyPayment | null;
  /** Oxirgi chek rad etilgan va undan keyin to'lov belgilanmagan bo'lsa */
  rejected?: MyPayment | null;
  /** To'lov muddati: "Bugun"dagi bilan bir xil hisob */
  payment?: TodayPayment;
  /** To'langan davrlar, eng yangisi birinchi */
  history?: PaidPeriod[];
}

/** To'langan davr. Sanalar YYYY-MM-DD, end ham davr ichida */
export interface PaidPeriod {
  start: string;
  end: string;
  amountUzs: number;
  paidOn: string;
  /** Shu davrdan hali qolgan pul (ustoz kutayotgan bo'lsa) */
  restUzs?: number;
}
