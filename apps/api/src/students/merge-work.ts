import type { Prisma } from "@onatili/db";
import { visibleToStudent } from "../essays/visibility";

type Side = { userId: string; studentId: string };

/**
 * Qo'lda kiritilgan o'quvchi (placeholder) botga ulanganda uning ishlari haqiqiy hisobga ko'chadi.
 * Aks holda placeholder o'chirilganda esselari ham o'chib ketadi (Essay → User: Cascade),
 * offline test natijalari esa o'quvchidan uziladi (SetNull).
 * Qaytaradi: ustoz baholagan, ko'chirilgan esselar soni (o'quvchiga xabar uchun)
 */
export async function moveStudentWork(tx: Prisma.TransactionClient, ph: Side, real: Side): Promise<number> {
  // Bitta guruh essesida o'quvchiga bitta esse: to'qnashsa, ustoz placeholder'ga kiritgani ustun (davomatdagi kabi)
  const own = await tx.essay.findMany({ where: { userId: ph.userId, batchId: { not: null } }, select: { batchId: true } });
  const batchIds = own.flatMap((e) => (e.batchId ? [e.batchId] : []));
  if (batchIds.length) await tx.essay.deleteMany({ where: { userId: real.userId, batchId: { in: batchIds } } });
  // Faqat o'quvchiga ko'rinadiganlari (e'lon qilinmagan guruh essesi — e'londa xabar oladi)
  const graded = await tx.essay.count({ where: { userId: ph.userId, enteredById: { not: null }, AND: [visibleToStudent] } });
  await tx.essay.updateMany({ where: { userId: ph.userId }, data: { userId: real.userId } });
  await tx.externalResult.updateMany({ where: { studentId: ph.studentId }, data: { studentId: real.studentId } });
  await tx.paymentFollowUp.updateMany({ where: { studentId: ph.studentId }, data: { studentId: real.studentId } });
  return graded;
}
