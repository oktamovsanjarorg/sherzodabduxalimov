import { absenceWord, ESSAY_RUBRIC, formatSum, type ChildDetail, type ChildEssay, type PaymentNoticeInput } from "@onatili/shared";
import { fmtScore, type AttendanceDay, type Band } from "@onatili/ui";
import { dayMonth, nearDay, weekdayName, ymdOfIso } from "../../lib/dates";

type Lesson = ChildDetail["lesson"];
type Record_ = ChildDetail["attendance"]["records"][number];

const ORDINAL = ["birinchi", "ikkinchi", "uchinchi", "toʻrtinchi", "beshinchi"];
const STRIP: Record<Record_["status"], AttendanceDay["status"]> = { PRESENT: "present", LATE: "late", ABSENT: "absent", EXCUSED: "none" };

export const came = (s: Record_["status"]) => s === "PRESENT" || s === "LATE";
export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

/** «Bugun, juma», «Kecha, payshanba» yoki «16-dekabr, chorshanba»; dars boʻlmagan boʻlsa null */
export function lessonDay(lesson: Lesson, today: string): string | null {
  if (!lesson.date) return null;
  const near = nearDay(lesson.date, today);
  const day = near === "bugun" ? "Bugun" : near === "kecha" ? "Kecha" : dayMonth(lesson.date);
  return `${day}, ${weekdayName(lesson.date)}`;
}

/** Kelmagan kun: shu oyda nechanchi marta va nima qilish kerakligi */
export function absentLine(records: readonly Record_[], date: string | null, today: string): string {
  const reason = records.find((r) => r.date === date)?.reason;
  const ask = reason ? `Sababi: ${absenceWord(reason)}.` : "Sababini ustozga yozing.";
  if (!date || date.slice(0, 7) !== today.slice(0, 7)) return ask;
  const n = records.filter((r) => r.status === "ABSENT" && r.date.slice(0, 7) === date.slice(0, 7) && r.date <= date).length;
  if (n < 2) return ask;
  return `Bu oyda ${ORDINAL[n - 1] ?? `${n}-`} marta. ${ask}`;
}

/** Oxirgi darslar chizigʻi: eskisidan yangisiga (records eng yangisi birinchi keladi) */
export function stripDays(records: readonly Record_[], count = 8): { days: AttendanceDay[]; label: string } {
  const last = records.slice(0, count).reverse();
  return {
    days: last.map((r) => ({ status: STRIP[r.status], grade: r.grade })),
    label: `Oxirgi ${last.length} darsdan ${last.filter((r) => came(r.status)).length} tasiga kelgan`,
  };
}

/** Ota-ona javobidagi 12 band mezon tartibida keladi: boʻlimi (guruh chizigʻi uchun) mezondan olinadi */
export function essayBands(e: ChildEssay): Band[] {
  if (e.bands.length !== ESSAY_RUBRIC.length) return [];
  return e.bands.map((b, i) => ({ score: b.score, max: b.max, group: ESSAY_RUBRIC[i]?.group ?? "" }));
}

/**
 * Ustoz hali baholamagan: AI taxmini faqat matnda aytiladi, ball boʻlib koʻrinmaydi (AI yakuniy baho qoʻymaydi).
 * ai — eng yangisi birinchi
 */
export function aiLine(name: string, ai: readonly ChildEssay[]): string {
  const first = ai[0];
  if (!first) return "";
  const head = `${firstName(name)} AI ga ${ai.length} ta esse yuborgan`;
  const second = ai[1];
  if (!second) return `${head}: taxminiy ball ${fmtScore(first.score)}.`;
  const two = `${fmtScore(second.score)} va ${fmtScore(first.score)}`;
  return ai.length === 2 ? `${head}: taxminiy ball ${two}.` : `${head}: oxirgi ikkitasida taxminiy ball ${two}.`;
}

/** Toʻlov muddati tugagan yoki oyning bir qismi qolgan (oʻquvchi ilovasidagi eslatma bilan bir xil hisob). Toʻlovi joyida boʻlsa null: ogohlantirish yoʻq */
export function owedPayment({ offline: off }: ChildDetail["payments"]): PaymentNoticeInput | null {
  if (!off) return null;
  const late = off.level === "due" || off.level === "overdue";
  if (!late && !off.restUzs) return null;
  return { level: late ? off.level : "none", feeUzs: off.feeUzs, coveredUntil: off.coveredUntil, daysLeft: null, restUzs: off.restUzs };
}

/** Toʻlovi joyida boʻlganda holat bitta gapda; maʼlumot boʻlmasa null */
export function paymentLine(p: ChildDetail["payments"]): { title: string; sub: string | null } | null {
  const off = p.offline;
  if (off) {
    if (off.feeUzs === 0) return { title: "Bepul oʻqiydi", sub: "Oylik toʻlov yoʻq" };
    const sub = off.feeUzs ? `Oyiga ${formatSum(off.feeUzs)} soʻm` : null;
    return { title: off.coveredUntil ? `Toʻlov ${dayMonth(off.coveredUntil)}gacha toʻlangan` : "Toʻlov hali kiritilmagan", sub };
  }
  if (p.subscription) return { title: `Online obuna ${dayMonth(ymdOfIso(p.subscription.endsAt))}gacha`, sub: p.subscription.planName };
  return null;
}
