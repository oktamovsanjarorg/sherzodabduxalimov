import type { PrismaClient } from "@onatili/db";
import { canRemind, tashkentToday } from "@onatili/shared";
import { defaultMonthlyFee } from "./fee";
import { payStateOf, payStateSelect, studentFee } from "./offline-state";
import { openPromises } from "./promises";

/** Kechikkan to'lovlar: To'lovlar sahifasidagi «Qarzdor» bilan bir xil. Va'da bergan o'quvchi va'da kunigacha sanalmaydi */
export async function overdueStudents(prisma: PrismaClient): Promise<{ id: string; days: number }[]> {
  const [students, defaultFee] = await Promise.all([
    prisma.studentProfile.findMany({
      where: { group: { isActive: true }, user: { role: "STUDENT", isBlocked: false } },
      select: { id: true, ...payStateSelect, group: { select: { monthlyFeeUzs: true } } },
    }),
    defaultMonthlyFee(prisma),
  ]);
  const promises = await openPromises(prisma, students, tashkentToday());
  return students
    .map((s) => ({ id: s.id, ...payStateOf(s, studentFee(s.feeUzs, s.group?.monthlyFeeUzs, defaultFee)), promise: promises.get(s.id) ?? null }))
    .flatMap((p) => (canRemind(p) ? [{ id: p.id, days: p.days }] : []));
}
