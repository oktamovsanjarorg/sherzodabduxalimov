import type { PrismaClient } from "@onatili/db";
import { type DateRange, monthOfYmd, type PaymentInsights, tashkentToday } from "@onatili/shared";
import { endedWithStudy, finishedSelect } from "../billing/finished";
import { rangeInstants } from "./stats-range";

const parents = {
  where: { status: "APPROVED" as const },
  take: 1,
  select: { phone: true, parent: { select: { firstName: true, lastName: true, phone: true } } },
};

function endingSubs(prisma: PrismaClient, range: DateRange) {
  const { from, to } = rangeInstants(range);
  return prisma.subscription.findMany({
    where: { status: { not: "CANCELLED" }, endsAt: { gte: from, lt: to }, user: { role: "STUDENT", isBlocked: false } },
    select: {
      id: true,
      userId: true,
      startsAt: true,
      endsAt: true,
      plan: { select: { name: true, priceUzs: true } },
      user: {
        select: { id: true, firstName: true, lastName: true, phone: true, student: { select: { id: true, ...finishedSelect, parents } } },
      },
    },
    orderBy: { endsAt: "asc" },
  });
}
export type EndingSub = Awaited<ReturnType<typeof endingSubs>>[number];

/** Davrda obunasi tugaydigan online o'quvchilar: kim uzaytirgan, kimniki tugab qolgan. Bir oyda bir odam bir marta sanaladi */
export async function loadOnline(prisma: PrismaClient, range: DateRange, offUserIds: Set<string>, collectedUzs: number) {
  const now = new Date();
  const subs = (await endingSubs(prisma, range)).filter((s) => !offUserIds.has(s.userId) && !endedWithStudy(s, s.user.student));
  const monthOf = (d: Date) => monthOfYmd(tashkentToday(d.getTime()));
  // endsAt bo'yicha tartiblangan: har oydan va har odamdan oxirgisi qoladi
  const due = [...new Map(subs.map((s) => [`${s.userId} ${monthOf(s.endsAt)}`, s])).values()];
  const last = new Map(subs.map((s) => [s.userId, s]));
  const later = await prisma.subscription.findMany({
    where: { userId: { in: [...last.keys()] }, status: "ACTIVE", endsAt: { gte: rangeInstants(range).to } },
    select: { userId: true },
  });
  const renewedUsers = new Set(later.map((l) => l.userId));
  const waiting = await prisma.payment.findMany({
    where: { status: "PENDING", OR: [{ planId: { not: null } }, { isGroupFee: true }] },
    select: { userId: true, amountUzs: true, isGroupFee: true },
  });
  // Guruh cheki faqat qarzdor yonidagi belgi uchun: puli offline qarz ichida, online kutilayotganga qo'shilmaydi
  const pending = waiting.filter((x) => !x.isGroupFee);
  const lapsed = [...last.values()].filter((s) => !renewedUsers.has(s.userId) && s.endsAt < now);
  const online: PaymentInsights["online"] = {
    due: due.length,
    renewed: due.filter((s) => renewedUsers.has(s.userId) || last.get(s.userId) !== s).length,
    lapsed: lapsed.length,
    expectedUzs: due.reduce((s, x) => s + x.plan.priceUzs, 0),
    collectedUzs,
    pendingReceipts: pending.length,
    pendingUzs: pending.reduce((s, x) => s + x.amountUzs, 0),
  };
  return { online, lapsed, renewedUsers, pendingUsers: new Set(waiting.map((x) => x.userId)) };
}

/** Keyingi oyda obunasi tugaydigan, hali uzaytirmagan online o'quvchilardan kutiladigan pul */
export async function nextMonthOnline(prisma: PrismaClient, next: DateRange, skip: (userId: string) => boolean): Promise<number> {
  const { from, to } = rangeInstants(next);
  const subs = await prisma.subscription.findMany({
    where: { status: "ACTIVE", endsAt: { gte: from, lt: to }, user: { role: "STUDENT", isBlocked: false } },
    select: { userId: true, plan: { select: { priceUzs: true } } },
  });
  return subs.filter((x) => !skip(x.userId)).reduce((s, x) => s + x.plan.priceUzs, 0);
}
