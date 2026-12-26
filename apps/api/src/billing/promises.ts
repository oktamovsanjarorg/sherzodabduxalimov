import type { PaymentPromise } from "@onatili/shared";
import type { PrismaClient } from "@onatili/db";
import { lastMoneyAt } from "./offline-money";
import { ymdOf } from "./offline-period";

/**
 * Kim qaysi kuni to'lashga va'da bergan: oxirgi PROMISE yozuvi (To'lovlar yoki Statistika'dan kiritilgan, oyidan qat'i nazar).
 * Va'dadan keyin to'lov kiritilgan bo'lsa, u bajarilgan hisoblanadi va keyingi qarzda qayta chiqmaydi.
 */
export async function openPromises(
  prisma: Pick<PrismaClient, "paymentFollowUp">,
  students: { id: string; offlinePayments: { createdAt: Date; parts?: { createdAt: Date }[] }[] }[],
  today: string,
): Promise<Map<string, PaymentPromise>> {
  const rows = await prisma.paymentFollowUp.findMany({
    where: { studentId: { in: students.map((s) => s.id) }, kind: "PROMISE", promisedAt: { not: null } },
    orderBy: { createdAt: "desc" },
    distinct: ["studentId"],
    select: { studentId: true, promisedAt: true, createdAt: true },
  });
  const pays = new Map(students.map((s) => [s.id, s.offlinePayments]));
  const open = rows.flatMap(({ studentId, promisedAt, createdAt }) => {
    if (!promisedAt || pays.get(studentId)?.some((p) => lastMoneyAt(p) > createdAt)) return [];
    const date = ymdOf(promisedAt);
    return [[studentId, { date, broken: date < today }] as const];
  });
  return new Map(open);
}
