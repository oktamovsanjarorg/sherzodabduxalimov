import { formatDay, formatMoney, MONTHS_UZ } from "./format";
import { debtSince } from "./ledger-status";
import { type ContactRelation, phoneKey } from "./student-contacts";
import { tashkentToday } from "./period";
import type { StudentDetail } from "./students-types";

// Panel, o'quvchi kartasining sof mantiqi (ko'rinishsiz)

/** To'lashi kerak bo'lgan pul. DUE: muddati o'tgan, lekin muhlat ichida; DEBTOR: muhlat ham o'tgan; REST: oyning bir qismi qolgan */
export interface StudentDebt {
  state: "DUE" | "DEBTOR" | "REST";
  /** null: guruhga oylik narx yozilmagan */
  amountUzs: number | null;
  /** Oxirgi to'langan davr oxiri (YYYY-MM-DD); hech to'lamagan bo'lsa null */
  coveredUntil: string | null;
  startedOn: string | null;
  /** amountUzs ichidan: qisman to'langan oylardan qolgani */
  restUzs: number;
}

/** Gap ichidagi sana: «10-dekabr», boshqa yil bo'lsa «2025-yil 10-dekabr» */
function dayInText(ymd: string, today?: string): string {
  const short = formatDay(ymd, { today });
  if (!short.includes(",")) return short;
  const [y, m, d] = ymd.split("-").map(Number) as [number, number, number];
  return `${y}-yil ${d}-${MONTHS_UZ[m - 1]}`;
}

export function debtText(d: StudentDebt, today?: string): { title: string; sub: string } {
  const title = d.amountUzs ? `${formatMoney(d.amountUzs)} toʻlashi kerak` : "Oylik toʻlovni toʻlashi kerak";
  if (d.state === "REST") return { title: `Yana ${formatMoney(d.restUzs)} qoldi`, sub: "Oyning bir qismini toʻlagan" };
  const rest = d.restUzs ? `, ${formatMoney(d.restUzs)}i oldingi oydan qolgan` : "";
  const from = d.coveredUntil ?? d.startedOn;
  if (d.state === "DEBTOR" && from) return { title, sub: `${debtSince(from, today ?? tashkentToday())}${rest}` };
  if (d.coveredUntil) return { title, sub: `Toʻlov muddati ${dayInText(d.coveredUntil, today)}da tugagan${rest}` };
  return { title, sub: d.startedOn ? `Oʻqishni ${dayInText(d.startedOn, today)}da boshlagan, hali toʻlamagan` : "Hali toʻlamagan" };
}

/** Botda ota-ona o'zi yozadi («ota», «Onasi», «buvi»), ustoz esa ro'yxatdan tanlaydi: ikkalasi bir ko'rinishga keltiriladi */
export function relationOf(raw: string | null | undefined): ContactRelation {
  const r = (raw ?? "").trim().toLowerCase();
  if (/^ota(si|m)?$|^(dada|ada|papa)(si|m)?$/.test(r)) return "Otasi";
  if (/^ona(si|m)?$|^(oyi|aya|mama)(si|m)?$/.test(r)) return "Onasi";
  if (!r || /ota.?ona/.test(r)) return "Ota-ona";
  return "Boshqa";
}

const WHOSE: Record<ContactRelation, string> = { Otasi: "otasi", Onasi: "onasi", "Ota-ona": "ota-onasi", Boshqa: "yaqini" };

/** «Kamola Hamidovaning onasi, Du-Chor-Ju 14:00» */
export const parentOfLine = (relation: string | null, student: { name: string; groupName: string | null }): string =>
  [`${student.name}ning ${WHOSE[relationOf(relation)]}`, student.groupName].filter(Boolean).join(", ");

const CALL: Record<ContactRelation, string> = { Otasi: "Otasiga", Onasi: "Onasiga", "Ota-ona": "Ota-onasiga", Boshqa: "Yaqiniga" };

export interface StudentCall {
  label: string;
  phone: string;
}

interface Callable {
  phone: string | null;
  info: { contacts: { relation: ContactRelation; phone: string }[] };
  parentList: Pick<StudentDetail["parentList"][number], "status" | "relation" | "phone">[];
}
/** Qo'ng'iroq tugmalari: o'quvchining o'zi, keyin ota-onasi (qo'lda kiritilgan va botga ulangan raqamlar, takrorsiz) */
export function studentCalls(s: Callable): { student: StudentCall | null; parents: StudentCall[] } {
  const all = [
    ...s.info.contacts.map((c) => ({ relation: c.relation, phone: c.phone })),
    ...s.parentList.flatMap((p) => (p.status === "APPROVED" && p.phone ? [{ relation: relationOf(p.relation), phone: p.phone }] : [])),
  ];
  const seen = new Set<string>();
  const parents = all.filter((c) => !seen.has(phoneKey(c.phone)) && seen.add(phoneKey(c.phone))).map((c) => ({ label: CALL[c.relation], phone: c.phone }));
  return { student: s.phone ? { label: "Oʻquvchiga", phone: s.phone } : null, parents };
}

/** «Umumiy»dagi Davomat qatori */
export function attendanceLine(a: StudentDetail["attendance30"]): { sub: string; percent: number | null } {
  if (!a.total) return { sub: "30 kunda belgilanmagan", percent: null };
  return { sub: a.absent ? `30 kunda ${a.absent} marta kelmagan` : "30 kunda hammasiga kelgan", percent: Math.round((a.present / a.total) * 100) };
}

/** «Umumiy»dagi Ota-ona qatori: botga ulangani (xabar boradi) va faqat raqami borligi (qo'ng'iroq) — ikki xil holat */
export function parentLine(s: Pick<StudentDetail, "parents" | "parentList">): string {
  const { pending, contacts } = s.parents;
  if (pending) return pending === 1 ? "Soʻrovi tasdiq kutmoqda" : `${pending} ta soʻrov tasdiq kutmoqda`;
  const linked = [...new Set(s.parentList.filter((p) => p.status === "APPROVED").map((p) => relationOf(p.relation)))];
  if (linked.length) return `${linked.includes("Otasi") && linked.includes("Onasi") ? "Ota-onasi" : NOUN[linked[0] ?? "Ota-ona"]} ulangan, xabarlar boradi`;
  return contacts ? "Raqami bor, botga ulanmagan" : "Ulanmagan, raqami ham yoʻq";
}
const NOUN: Record<ContactRelation, string> = { Otasi: "Otasi", Onasi: "Onasi", "Ota-ona": "Ota-onasi", Boshqa: "Yaqini" };

/** «Natijalar»dagi Ilovada kartasi: bo'sh kataklar o'rniga bitta gap */
export function appUseLine(st: Pick<StudentDetail["stats"], "lessonsCompleted" | "testsTaken" | "averagePercent">): string {
  if (!st.lessonsCompleted && !st.testsTaken) return "Hali dars koʻrmagan va test ishlamagan";
  const lessons = st.lessonsCompleted ? `${st.lessonsCompleted} ta dars koʻrgan` : "Hali dars koʻrmagan";
  if (!st.testsTaken) return `${lessons}, test ishlamagan`;
  return `${lessons}, ${st.testsTaken} ta test ishlagan${st.averagePercent === null ? "" : `, oʻrtacha ${st.averagePercent}%`}`;
}
