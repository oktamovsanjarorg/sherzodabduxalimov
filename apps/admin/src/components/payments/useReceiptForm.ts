import { type ChatReceiptView, dayWith, defaultPeriodEnd, monthOfYmd, type ReceiptDue, type ReceiptStudent, splitReceipt } from "@onatili/shared";
import { useState } from "react";
import { digitsOf } from "./pay-fields";

export const rangeText = (d: { start: string; end: string }) => `${dayWith(d.start, "")} – ${dayWith(d.end, "")}`;
const dueText = (d: ReceiptDue) => (d.kind === "REST" ? `${rangeText(d)} qolgani` : rangeText(d));
const keyOf = (d: ReceiptDue) => `${d.kind}:${d.start}`;
const ALL = "ALL";
export const OWN = "OWN";
export const OTHER = "OTHER";

/** Bir nechta farzand tanlanganda umumiy davrlar. Har birining oʻz sanasi boʻlsa, bittasi: har kim oʻz navbatdagi davriga */
function dueOptions(picked: ReceiptStudent[]) {
  const [first, ...rest] = picked;
  if (!first) return [];
  if (!rest.length) return first.dues.map((d) => ({ value: keyOf(d), label: dueText(d) }));
  const [due] = first.dues;
  const same = due && rest.every((s) => s.dues[0] && keyOf(s.dues[0]) === keyOf(due) && s.dues[0].end === due.end);
  return [{ value: OWN, label: same ? dueText(due) : "Har biri oʻz oyiga" }];
}

/** Botdagi chek formasi: kim uchun, qaysi oy, summa. Summa rasmdan oʻqilmaydi: ustoz yozmaguncha boʻsh turadi */
export function useReceiptForm(r: ChatReceiptView) {
  const { students } = r;
  const owing = students.filter((s) => s.owes);
  const only = students.length === 1 ? students[0] : owing.length === 1 ? owing[0] : undefined;
  const [who, setWho] = useState(only?.studentId ?? "");
  const [month, setMonth] = useState("");
  const [start, setStart] = useState("");
  const [amount, setAmount] = useState("");

  const picked = who === ALL ? students : students.filter((s) => s.studentId === who);
  const options = dueOptions(picked);
  const monthValue = month === OTHER || options.some((o) => o.value === month) ? month : (options[0]?.value ?? "");
  const dueOf = (s: ReceiptStudent): ReceiptDue | undefined => {
    if (monthValue !== OTHER) return s.dues.find((d) => keyOf(d) === monthValue) ?? s.dues[0];
    const amountUzs = s.dues.find((d) => d.kind === "PERIOD")?.amountUzs ?? null;
    return start ? { kind: "PERIOD", month: monthOfYmd(start), start, end: defaultPeriodEnd(start), amountUzs } : undefined;
  };
  const picks = picked.flatMap((s) => {
    const due = dueOf(s);
    return due ? [{ studentId: s.studentId, name: s.firstName, due }] : [];
  });
  const sum = Number(amount || 0);
  const price = picks.length && picks.every((p) => p.due.amountUzs) ? picks.reduce((t, p) => t + (p.due.amountUzs ?? 0), 0) : null;
  const names = new Set(students.map((s) => s.firstName));
  return {
    who,
    setWho,
    whoOptions: [
      ...students.map((s) => ({ value: s.studentId, label: names.size === students.length ? s.firstName : s.name })),
      ...(students.length > 1 ? [{ value: ALL, label: students.length === 2 ? "Ikkalasi" : "Hammasi" }] : []),
    ],
    month: monthValue,
    setMonth,
    monthOptions: options.length ? [...options, { value: OTHER, label: "Boshqa" }] : [],
    start,
    setStart,
    sum,
    setAmount: (v: string) => setAmount(digitsOf(v)),
    price,
    picks,
    lines: sum >= 1000 && picks.length ? splitReceipt(sum, picks) : null,
  };
}
export type ReceiptForm = ReturnType<typeof useReceiptForm>;
