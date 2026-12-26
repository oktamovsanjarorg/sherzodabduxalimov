import type { Prisma, PrismaClient } from "@onatili/db";
import { addDays, currentMonth, monthBounds, monthIncome, type AppMoney, type GroupMoney, type MonthIncome } from "@onatili/shared";
import { dateCol, effective, type PayRecord } from "./offline-period";

type Db = Pick<PrismaClient, "offlinePayment" | "payment">;

/** Tushumga kerakli ustunlar. Excel ham shu bilan o'qiydi */
export const groupMoneySelect = {
  month: true,
  periodStart: true,
  periodEnd: true,
  paidOn: true,
  createdAt: true,
  amountUzs: true,
  student: { select: { group: { select: { isActive: true } }, user: { select: { isBlocked: true } } } },
} satisfies Prisma.OfflinePaymentSelect;
type GroupPayment = PayRecord & { amountUzs: number; student: { group: { isActive: boolean } | null; user: { isBlocked: boolean } } };

/** Bazadagi yozuv -> umumiy hisob (`monthIncome`) kutadigan ko'rinish. Excel ham shu ikkisidan foydalanadi */
export const groupMoney = (p: GroupPayment): GroupMoney => ({
  month: p.month,
  receivedOn: effective(p).paidOn,
  amountUzs: p.amountUzs,
  studying: !!p.student.group?.isActive && !p.student.user.isBlocked,
});
/** Ilovadagi chek nima uchun: tarif nomi, guruh oyligi yoki esse */
export const receiptTitle = (p: { plan: { name: string } | null; isGroupFee: boolean }) => p.plan?.name ?? (p.isGroupFee ? "Oylik toʻlov" : "Esse tekshiruvi");
export const appMoneySelect = { createdAt: true, amountUzs: true, planId: true, isGroupFee: true } satisfies Prisma.PaymentSelect;
export const appMoney = (p: Prisma.PaymentGetPayload<{ select: typeof appMoneySelect }>): AppMoney => ({
  month: currentMonth(p.createdAt),
  // Guruh cheki alohida belgilanadi; tarifi yo'q qolgani — esse (esse o'chirilgan bo'lsa ham pul esseniki)
  kind: p.isGroupFee ? "GROUP" : p.planId ? "ONLINE" : "ESSAY",
  amountUzs: p.amountUzs,
});

/** Ketma-ket oylar tushumi (eskidan yangiga). groupId berilsa faqat shu guruhda olingan oylik to'lovlar: online va esse guruhga tegishli emas */
export async function loadIncome(prisma: Db, months: string[], groupId?: string): Promise<MonthIncome[]> {
  const from = monthBounds(months[0] ?? currentMonth()).start;
  const to = monthBounds(months.at(-1) ?? currentMonth()).end;
  const createdAt = { gte: new Date(`${from}T00:00:00+05:00`), lt: new Date(`${addDays(to, 1)}T00:00:00+05:00`) };
  const [groups, app] = await Promise.all([
    prisma.offlinePayment.findMany({
      where: {
        ...(groupId ? { groupId } : {}),
        // Shu oylar uchun to'langan yoki shu oylarda olingan (eski yozuvda olingan kun yo'q: kiritilgan kun)
        OR: [{ month: { in: months } }, { paidOn: { gte: dateCol(from), lte: dateCol(to) } }, { paidOn: null, createdAt }],
      },
      select: groupMoneySelect,
    }),
    groupId ? [] : prisma.payment.findMany({ where: { status: "APPROVED", createdAt }, select: appMoneySelect }),
  ]);
  const g = groups.map(groupMoney);
  const a = app.map(appMoney);
  return months.map((m) => monthIncome(m, g, a));
}
