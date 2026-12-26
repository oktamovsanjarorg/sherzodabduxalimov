import type { Prisma, PrismaClient } from "@onatili/db";
import {
  addDays,
  currentMonth,
  monthBounds,
  monthIncome,
  rangeMonths,
  tashkentToday,
  type AppMoney,
  type DateRange,
  type GroupMoney,
  type MonthIncome,
} from "@onatili/shared";
import { type MoneyRecord, moneyParts, moneySelect } from "./offline-money";
import { dateCol } from "./offline-period";

type Db = Pick<PrismaClient, "offlinePayment" | "payment">;

/** Tushumga kerakli ustunlar. Excel ham shu bilan o'qiydi */
export const groupMoneySelect = {
  ...moneySelect,
  studentId: true,
  student: { select: { group: { select: { isActive: true } }, user: { select: { isBlocked: true } } } },
} satisfies Prisma.OfflinePaymentSelect;
type GroupPayment = MoneyRecord & {
  studentId: string;
  student: { group: { isActive: boolean } | null; user: { isBlocked: boolean } };
};

/** Bazadagi yozuv (bo'lib berilgan bo'lsa har bir pul alohida) -> umumiy hisob (`monthIncome`) kutadigan ko'rinish. Excel ham shu ikkisidan foydalanadi */
export const groupMoney = (p: GroupPayment): GroupMoney[] =>
  moneyParts(p).map((x) => ({
    month: p.month,
    receivedOn: x.paidOn,
    amountUzs: x.amountUzs,
    studying: !!p.student.group?.isActive && !p.student.user.isBlocked,
    studentId: p.studentId,
  }));
/** Ilovadagi chek nima uchun: tarif nomi, guruh oyligi yoki esse */
export const receiptTitle = (p: { plan: { name: string } | null; isGroupFee: boolean }) => p.plan?.name ?? (p.isGroupFee ? "Oylik toʻlov" : "Esse tekshiruvi");
export const appMoneySelect = { createdAt: true, amountUzs: true, planId: true, isGroupFee: true } satisfies Prisma.PaymentSelect;
export const appMoney = (p: Prisma.PaymentGetPayload<{ select: typeof appMoneySelect }>): AppMoney => ({
  day: tashkentToday(p.createdAt.getTime()),
  // Guruh cheki alohida belgilanadi; tarifi yo'q qolgani — esse (esse o'chirilgan bo'lsa ham pul esseniki)
  kind: p.isGroupFee ? "GROUP" : p.planId ? "ONLINE" : "ESSAY",
  amountUzs: p.amountUzs,
});

/** Ketma-ket oylar tushumi (eskidan yangiga). groupId berilsa faqat shu guruhda olingan oylik to'lovlar: online va esse guruhga tegishli emas */
export async function loadIncome(prisma: Db, months: string[], groupId?: string): Promise<MonthIncome[]> {
  const from = monthBounds(months[0] ?? currentMonth()).start;
  const to = monthBounds(months.at(-1) ?? currentMonth()).end;
  const money = await loadMoney(prisma, { from, to }, groupId);
  return months.map((m) => monthIncome(m, money.groups, money.app));
}

/** Davrga tegishli hamma pul: shu oylar uchun to'langani va shu kunlarda olingani. Yig'indi — `rangeIncome` / `monthIncome` */
export async function loadMoney(prisma: Db, { from, to }: DateRange, groupId?: string): Promise<{ groups: GroupMoney[]; app: AppMoney[] }> {
  const months = rangeMonths({ from, to });
  const createdAt = { gte: new Date(`${from}T00:00:00+05:00`), lt: new Date(`${addDays(to, 1)}T00:00:00+05:00`) };
  const [groups, app] = await Promise.all([
    prisma.offlinePayment.findMany({
      where: {
        ...(groupId ? { groupId } : {}),
        // Shu oylar uchun to'langan yoki shu oylarda olingan (eski yozuvda olingan kun yo'q: kiritilgan kun)
        OR: [
          { month: { in: months } },
          { paidOn: { gte: dateCol(from), lte: dateCol(to) } },
          { paidOn: null, createdAt },
          { parts: { some: { paidOn: { gte: dateCol(from), lte: dateCol(to) } } } },
        ],
      },
      select: groupMoneySelect,
    }),
    groupId ? [] : prisma.payment.findMany({ where: { status: "APPROVED", createdAt }, select: appMoneySelect }),
  ]);
  return { groups: groups.flatMap(groupMoney), app: app.map(appMoney) };
}
