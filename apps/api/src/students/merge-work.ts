import type { Prisma } from "@onatili/db";
import { visibleToStudent } from "../essays/visibility";
import { binEssays, type Bin } from "./merge-collisions";

type Side = { userId: string; studentId: string };

/**
 * Qo'lda kiritilgan o'quvchi (placeholder) botga ulanganda uning ishlari haqiqiy hisobga ko'chadi.
 * Aks holda placeholder o'chirilganda esselari ham o'chib ketadi (Essay → User: Cascade),
 * offline test natijalari esa o'quvchidan uziladi (SetNull).
 * Qaytaradi: ustoz baholagan, ko'chirilgan esselar soni (o'quvchiga xabar uchun)
 */
export async function moveStudentWork(tx: Prisma.TransactionClient, ph: Side, real: Side, bin: Bin): Promise<number> {
  // Bitta guruh essesida o'quvchiga bitta esse: to'qnashsa, ustoz placeholder'ga kiritgani ustun (davomatdagi kabi)
  const own = await tx.essay.findMany({ where: { userId: ph.userId, batchId: { not: null } }, select: { batchId: true } });
  const batchIds = own.flatMap((e) => (e.batchId ? [e.batchId] : []));
  await binEssays(tx, bin, real.userId, batchIds);
  // Faqat o'quvchiga ko'rinadiganlari (e'lon qilinmagan guruh essesi — e'londa xabar oladi)
  const graded = await tx.essay.count({ where: { userId: ph.userId, enteredById: { not: null }, AND: [visibleToStudent] } });
  await tx.essay.updateMany({ where: { userId: ph.userId }, data: { userId: real.userId } });
  await tx.externalResult.updateMany({ where: { studentId: ph.studentId }, data: { studentId: real.studentId } });
  await tx.paymentFollowUp.updateMany({ where: { studentId: ph.studentId }, data: { studentId: real.studentId } });
  await moveAbsenceNotices(tx, ph, real);
  await moveStudentInfo(tx, ph, real);
  return graded;
}

/** Oldindan aytilgan kunlar; ikkalasida bir kun bo'lsa haqiqiy hisobdagisi qoladi */
async function moveAbsenceNotices(tx: Prisma.TransactionClient, ph: Side, real: Side) {
  const own = await tx.absenceNotice.findMany({ where: { studentId: real.studentId }, select: { date: true } });
  await tx.absenceNotice.updateMany({
    where: { studentId: ph.studentId, date: { notIn: own.map((n) => n.date) } },
    data: { studentId: real.studentId },
  });
}

/** Ustoz qo'lda kiritgan qo'shimcha ma'lumot va ota-ona raqamlari; bo'sh joylar haqiqiy hisobdagini o'chirmaydi */
async function moveStudentInfo(tx: Prisma.TransactionClient, ph: Side, real: Side) {
  const p = await tx.studentProfile.findUniqueOrThrow({ where: { id: ph.studentId }, select: { birthDate: true, school: true, address: true, note: true } });
  const filled = Object.fromEntries(Object.entries(p).filter(([, v]) => v !== null));
  await tx.studentProfile.update({ where: { id: real.studentId }, data: filled });
  await tx.studentContact.updateMany({ where: { studentId: ph.studentId }, data: { studentId: real.studentId } });
}
