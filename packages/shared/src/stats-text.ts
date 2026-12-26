import { formatScore } from "./billing-types";
import { isThisMonth } from "./date-range";
import type { TeacherStats } from "./stats-types";

// Statistika sahifasidagi yozuvlar: hisob API'da (stats.controller.ts), bu yerda faqat matni

export interface StatsLine {
  label: string;
  value: string;
}

const count = (n: number) => `${n} ta`;

/** «30 ta: 25 guruhda, 5 guruhsiz» (son soʻzidan ajralmaydi). 0 boʻlgani yozilmaydi. «Online» — faqat obunaga toʻlaganlar */
export function studentsLine(s: TeacherStats["students"]): string {
  const parts: [number, string][] = [
    [s.offline, "guruhda"],
    [s.online, "online"],
    [s.noGroup, "guruhsiz"],
    [s.unreviewed, "koʻrib chiqilmagan"],
  ];
  const text = parts.flatMap(([n, l]) => (n > 0 ? [`${n}\u00a0${l}`] : [])).join(", ");
  return text ? `${count(s.total)}: ${text}` : count(s.total);
}

const hasEssays = (e: TeacherStats["essays"]) => e.submitted + e.checkedByTeacher + e.checkedByAi > 0;

/** Davrning asosiy sonlari, bitta karta. Shu davrda boʻlmagan narsa qator boʻlib chiqmaydi, `statsMissing` aytadi */
export function statsLines(s: TeacherStats): StatsLine[] {
  const out: StatsLine[] = [
    { label: "Oʻquvchilar", value: studentsLine(s.students) },
    { label: "Faol oʻquvchilar", value: count(s.students.active) },
  ];
  if (s.attendance.rate !== null) out.push({ label: "Davomat", value: `${s.attendance.rate}%` });
  if (s.tests.avgPercent !== null) out.push({ label: "Test natijasi", value: `${s.tests.avgPercent}%, ${count(s.tests.attempts)} test` });
  if (hasEssays(s.essays))
    out.push(
      { label: "Yuborilgan esse", value: count(s.essays.submitted) },
      { label: "Ustoz tekshirgan", value: count(s.essays.checkedByTeacher) },
      { label: "AI tekshirgan", value: count(s.essays.checkedByAi) },
    );
  if (s.essays.avgScore !== null) out.push({ label: "Oʻrtacha esse bahosi", value: `${formatScore(s.essays.avgScore)} / 24` });
  return out;
}

/** «Bu oy hali maʼlumot yoʻq: qiyin mavzular, sinov natijalari.» Boshqa davrda «Bu davrda…»; hammasi bor boʻlsa null */
export function statsMissing(s: TeacherStats, today: string): string | null {
  const parts: [boolean, string][] = [
    [s.attendance.rate !== null, "davomat"],
    [hasEssays(s.essays), "esselar"],
    [s.tests.weakTopics.length > 0, "qiyin mavzular"],
    [s.mocks.attempts > 0, "sinov natijalari"],
    [s.top.length > 0, "eng yaxshi natijalar"],
    [s.weeks.some((w) => w.lessons + w.tests + w.essays > 0), "haftalik faollik"],
  ];
  const missing = parts.flatMap(([has, l]) => (has ? [] : [l]));
  return missing.length ? `${isThisMonth(s.range, today) ? "Bu oy" : "Bu davrda"} hali maʼlumot yoʻq: ${missing.join(", ")}.` : null;
}

/** «Du-Chor-Ju 14:00, bu oy 2 marta kelmadi» */
export function attentionLine(a: Pick<TeacherStats["attention"][number], "group" | "reasons">): string {
  const text = [a.group, ...a.reasons.map((r) => r.charAt(0).toLowerCase() + r.slice(1))].filter(Boolean).join(", ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}
