import type { ExternalRowInput } from "@onatili/shared";

export type Prev = {
  id: string;
  key: string;
  manualMatch: boolean;
  studentId: string | null;
  essayScore: number | null;
  /** Skaner o'qigan javoblar: kalit keyin tuzatilgan bo'lsa ham fayldagidek */
  scanAnswers: string | null;
};
type Incoming = Pick<ExternalRowInput, "key" | "answers">;

/** «name:ali#2» — fayldagi ikkinchi Ali: raqam faqat fayl tartibini bildiradi */
const nameOf = (key: string) => key.replace(/#\d+$/, "");
const countBy = (xs: (string | null)[]) => {
  const n = new Map<string, number>();
  for (const x of xs) if (x) n.set(x, (n.get(x) ?? 0) + 1);
  return n;
};

/** Qo'lda bog'langan o'quvchilar boshqa qatorga berilmaydi. Qatorining ismi yangi faylda yo'q bo'lsa (skanerda to'g'rilangan) — ochiq */
export function takenStudents(old: Prev[], rows: Incoming[]): Set<string> {
  const incoming = new Set(rows.map((r) => r.key));
  const linked = countBy(old.map((r) => r.studentId));
  return new Set(old.flatMap((r) => (r.manualMatch && r.studentId && (incoming.has(r.key) || linked.get(r.studentId) !== 1) ? [r.studentId] : [])));
}

/**
 * Qayta yuklashda avvalgi qatorni topish (esse balli va bog'lanish o'shaniki). Bir qator ikki marta olinmaydi:
 * 1) adashlar: javoblari aynan o'sha bo'lgani (faylda tartibi almashgan bo'lishi mumkin);
 * 2) kalit (ism);
 * 3) shu o'quvchiga bog'langan yagona qator, agar uning ismi yangi faylda uchramasa (skanerda ism boshqacha yozilgan).
 */
export function previousRows(old: Prev[], rows: Incoming[], studentOf: (key: string) => string | null): Map<string, Prev> {
  const out = new Map<string, Prev>();
  const taken = new Set<string>();
  const take = (key: string, p: Prev | undefined) => {
    if (!p || out.has(key) || taken.has(p.id)) return;
    out.set(key, p);
    taken.add(p.id);
  };
  const namesakes = countBy(rows.map((r) => nameOf(r.key)));
  for (const r of rows) {
    if ((namesakes.get(nameOf(r.key)) ?? 0) < 2) continue;
    const same = old.filter((p) => nameOf(p.key) === nameOf(r.key) && p.scanAnswers === r.answers);
    take(r.key, same.find((p) => p.key === r.key) ?? (same.length === 1 ? same[0] : undefined));
  }
  const byKey = new Map(old.map((p) => [p.key, p]));
  for (const r of rows) take(r.key, byKey.get(r.key));
  const incoming = new Set(rows.map((r) => r.key));
  const linked = countBy(old.map((p) => p.studentId));
  for (const r of rows) {
    const student = studentOf(r.key);
    if (student && linked.get(student) === 1)
      take(
        r.key,
        old.find((p) => p.studentId === student && !incoming.has(p.key)),
      );
  }
  return out;
}
