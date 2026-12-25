/**
 * Ustoz yordamchisi: bazadagi faktlardan chiqarilgan tavsiyalar. Har tavsiyada «nega» (aniq raqam)
 * va «nima qilish» (sahifaga havola) bor: umumiy maslahat emas, aniq ish.
 */
export type AdviceLevel = "urgent" | "important" | "idea";
export type AdviceArea = "content" | "learning" | "attendance" | "essays" | "payments" | "parents" | "activity";

export const ADVICE_AREA_LABELS: Record<AdviceArea, string> = {
  content: "Kontent",
  learning: "Oʻzlashtirish",
  attendance: "Davomat",
  essays: "Esse",
  payments: "Toʻlov",
  parents: "Ota-onalar",
  activity: "Faollik",
};

export interface Advice {
  /** Barqaror kalit: yashirish shu bo'yicha (son oshsa qaytadi) */
  key: string;
  level: AdviceLevel;
  area: AdviceArea;
  title: string;
  /** Faktlar: nimaga asoslangan */
  why: string;
  /** «Bugun» uchun qisqa koʻrinishi (bitta qator). Toʻliq matni «Maslahatlar»da */
  short?: { title: string; sub: string };
  /** Yashirish uchun son (o'quvchilar, esselar...) */
  count: number;
  action?: { label: string; to: string };
}

export interface PlatformAdvice {
  generatedAt: string;
  /** Qisqa ko'rsatkichlar: AI va ekran uchun */
  pulse: { label: string; value: string; hint?: string }[];
  advice: Advice[];
}

export interface StudentSkill {
  label: string;
  percent: number;
  source: string;
  /** Qayerdan chiqqan: qog'oz sinov bo'limi, ilovadagi testlar mavzusi, esse mezoni */
  from: "sinov" | "app" | "essay";
}

export interface StudentAdvice {
  generatedAt: string;
  /** Kuchli va zaif tomonlar: bo'lim/mavzu/mezon bo'yicha foiz */
  strengths: StudentSkill[];
  weaknesses: StudentSkill[];
  advice: Advice[];
  /** Keyingi qadamlar: aniq dars/test */
  next: { label: string; to?: string }[];
}

/** «Bugun»dagi «Kutayotgan ishlar» shularni son bilan aytadi (toʻlov kechikkan, chek kutmoqda): tavsiyada takrorlanmaydi */
const SAID_IN_TODO = /^payments:(receipts|debtors:)/;

/** «Bugun»dagi «Yordamchi tavsiyasi»: gʻoyalarsiz va tepada aytilganlarsiz */
export const todayAdvice = (all: Advice[]) => all.filter((a) => a.level !== "idea" && !SAID_IN_TODO.test(a.key));

export const ADVICE_LEVEL_ORDER: Record<AdviceLevel, number> = { urgent: 0, important: 1, idea: 2 };
export const sortAdvice = (a: Advice[]) => [...a].sort((x, y) => ADVICE_LEVEL_ORDER[x.level] - ADVICE_LEVEL_ORDER[y.level]);

/** O'quvchi kartasidagi «AI xulosasi» */
export interface StudentSummaryView {
  /** Saqlangan oxirgi xulosa: ko'pi bilan 2 gap */
  summary: { lines: string[]; createdAt: string } | null;
  /** Xulosa chiqarishga natija yetarli */
  enough: boolean;
  /** Xulosadan keyin yangi natija kelgan */
  outdated: boolean;
}
/** unchanged: yangi natija yo'q, AI chaqirilmadi, avvalgi xulosa qaytdi */
export type StudentSummaryReply = StudentSummaryView & { unchanged: boolean };
