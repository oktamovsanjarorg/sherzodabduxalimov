import type { Prisma } from "@onatili/db";
import { daysBetween, monthLabel, periodLabel } from "@onatili/shared";
import { groupMoneySelect } from "../billing/month-income";
import { moneyParts, paymentRest } from "../billing/offline-money";
import { effective } from "../billing/offline-period";
import { studentFee } from "../billing/offline-state";
import type { Sheet } from "./xlsx";

export const fullName = (u: { firstName: string; lastName: string | null } | null | undefined) =>
  u ? [u.firstName, u.lastName].filter(Boolean).join(" ") : "";
const TZ_MS = 5 * 3600 * 1000; // Toshkent, UTC+5 (yozgi vaqt yo'q)
/** "2026-11-09 14:05" Toshkent vaqti bo'yicha */
export const dt = (d: Date | null | undefined) => (d ? new Date(d.getTime() + TZ_MS).toISOString().slice(0, 16).replace("T", " ") : "");

export const offlineSheetSelect = {
  ...groupMoneySelect,
  group: { select: { name: true } },
  markedBy: { select: { firstName: true, lastName: true } },
  student: {
    select: {
      feeUzs: true,
      group: { select: { isActive: true, monthlyFeeUzs: true } },
      user: { select: { firstName: true, lastName: true, isBlocked: true } },
    },
  },
} satisfies Prisma.OfflinePaymentSelect;
type OfflineRow = Prisma.OfflinePaymentGetPayload<{ select: typeof offlineSheetSelect }>;

/** Guruh to'lovlari. Oy bo'lib to'langan bo'lsa har bir pul alohida qator (jami ikki marta sanalmasin), qolgani oxirgisida */
export function offlineSheet(rows: OfflineRow[], defaultFee: number | null): Sheet {
  return {
    name: "Naqd toʻlovlar",
    columns: [
      { header: "Qaysi oy uchun", width: 16 },
      { header: "Davr", width: 16 },
      { header: "Toʻlov sanasi", width: 13 },
      { header: "Kechikish (kun)", width: 11 },
      { header: "Oʻquvchi", width: 30 },
      { header: "Guruh", width: 14 },
      { header: "Summa (soʻm)", width: 13 },
      { header: "Izoh", width: 30 },
      { header: "Belgilagan", width: 22 },
      { header: "Belgilangan vaqt", width: 17 },
      { header: "Shu oydan qolgani (soʻm)", width: 15 },
    ],
    rows: rows.flatMap((o) => {
      const e = effective(o);
      const rest = paymentRest(o, studentFee(o.student.feeUzs, o.student.group?.monthlyFeeUzs, defaultFee));
      const money = moneyParts(o);
      return money.map((m, i) => [
        monthLabel(o.month),
        periodLabel(e.start, e.end),
        m.paidOn,
        Math.max(0, daysBetween(e.start, m.paidOn)),
        fullName(o.student.user),
        o.group?.name,
        m.amountUzs,
        m.note,
        fullName(o.markedBy),
        dt(m.at),
        i === money.length - 1 && rest?.confirmed ? rest.restUzs : null,
      ]);
    }),
  };
}
