import { z } from "zod";
import { MONTH_RE } from "./billing-types";
import { periodEndFor, YMD_RE } from "./period";

/** Botga rasm bo'lib kelgan chek: ota-ona yoki guruh o'quvchisi yuborgan. Summani ustoz yozadi (rasmdan o'qilmaydi) */
export type ChatReceiptStatus = "PENDING" | "ACCEPTED" | "DISMISSED";

/** Pul nima uchun bo'lishi mumkin. REST: qisman to'langan oyning qolgani; PERIOD: navbatdagi davr */
export interface ReceiptDue {
  kind: "REST" | "PERIOD";
  month: string;
  start: string;
  end: string;
  /** Qolgani yoki oylik narx. null: narx noma'lum */
  amountUzs: number | null;
}
export interface ReceiptStudent {
  studentId: string;
  name: string;
  firstName: string;
  groupName: string;
  /** Muddati kelgan yoki oldingi oydan qolgani bor */
  owes: boolean;
  /** Birinchisi odatdagisi */
  dues: ReceiptDue[];
}
export interface ChatReceiptView {
  id: string;
  status: ChatReceiptStatus;
  sentAt: string;
  from: { userId: string; name: string; /** «2 oʻquvchining onasi», o'quvchining o'zi bo'lsa guruhi */ note: string | null };
  /** Rasm ostidagi yozuv */
  text: string | null;
  /** Nechta rasm: albom qilib yuborilsa hammasi bitta chekda */
  photos: number;
  students: ReceiptStudent[];
  /** ACCEPTED: nima yozilgan. Tarix uchun */
  payments: { name: string; month: string; amountUzs: number }[];
  reviewedBy: string | null;
}

const ymd = z.string().regex(YMD_RE, "Sana notoʻgʻri");
export const receiptLineInput = z.object({
  studentId: z.string().min(1),
  kind: z.enum(["REST", "PERIOD"]),
  month: z.string().regex(MONTH_RE),
  start: ymd,
  end: ymd,
  amountUzs: z.number().int().min(1000, "Summa juda kichik").max(100_000_000),
});
export const receiptAcceptInput = z.object({
  lines: z
    .array(receiptLineInput)
    .min(1)
    .max(10)
    .refine((l) => new Set(l.map((x) => x.studentId)).size === l.length, "Bir oʻquvchi ikki marta tanlangan"),
});
export type ReceiptLine = z.infer<typeof receiptLineInput>;

/**
 * Bitta chekdagi pul farzandlarga qanday bo'linadi: har biri o'z narxini oladi, yetmasa navbat bilan (oxirgisi «Qisman» bo'ladi),
 * ortig'i oxirgisiga. Summa narxlar yig'indisiga karrali bo'lsa (1 000 000 = 2 oy) davr ham shuncha oyga cho'ziladi.
 * Bir nechta farzandda birining narxi noma'lum bo'lsa null: bo'lib bo'lmaydi.
 */
export function splitReceipt(totalUzs: number, picks: readonly { studentId: string; due: ReceiptDue }[]): ReceiptLine[] | null {
  const price = picks.reduce((t, p) => t + (p.due.amountUzs ?? 0), 0);
  if (!picks.length || (picks.length > 1 && picks.some((p) => !p.due.amountUzs))) return null;
  const times = price ? totalUzs / price : 1;
  const months = Number.isInteger(times) && times >= 1 && times <= 12 && picks.every((p) => p.due.kind === "PERIOD") ? times : 1;
  let left = totalUzs;
  return picks.flatMap(({ studentId, due }, i) => {
    const amountUzs = i === picks.length - 1 ? left : Math.min(left, (due.amountUzs ?? 0) * months);
    left -= amountUzs;
    const end = due.kind === "PERIOD" ? periodEndFor(due.start, months) : due.end;
    return amountUzs > 0 ? [{ studentId, kind: due.kind, month: due.month, start: due.start, end, amountUzs }] : [];
  });
}

/** «Dilnozaning onasi»; farzandi ko'p bo'lsa «2 oʻquvchining onasi» */
export const senderNote = (note: string | null, children: number) =>
  note && children > 1 ? `${children} oʻquvchining ${/(ota-onasi|onasi|otasi)$/.exec(note)?.[0] ?? "ota-onasi"}` : note;
