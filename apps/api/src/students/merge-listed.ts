import type { Prisma, StudentProfile } from "@onatili/db";
import { binPayments, dropAttendance, type Bin } from "./merge-collisions";

/**
 * Ustoz kiritgan yozuvning davomati, to'lovlari va ota-onalari botdagi hisobga ko'chadi: bir kunga/oyga bitta yozuv,
 * to'qnashsa ustoz yozgani ustun. Qaytaradi: botdagi hisobdan olingan davomat (birlashtirish yozuvida qoladi).
 */
export async function moveRecords(tx: Prisma.TransactionClient, listedId: string, realId: string, bin: Bin) {
  const att = await tx.attendance.findMany({ where: { studentId: listedId }, select: { date: true } });
  const dropped = await dropAttendance(
    tx,
    realId,
    att.map((a) => a.date),
  );
  await tx.attendance.updateMany({ where: { studentId: listedId }, data: { studentId: realId } });
  const pays = await tx.offlinePayment.findMany({ where: { studentId: listedId }, select: { month: true } });
  await binPayments(
    tx,
    bin,
    realId,
    pays.map((p) => p.month),
  );
  await tx.offlinePayment.updateMany({ where: { studentId: listedId }, data: { studentId: realId } });
  const links = await tx.parentLink.findMany({ where: { studentId: listedId } });
  for (const l of links) {
    const dup = await tx.parentLink.findUnique({ where: { parentId_studentId: { parentId: l.parentId, studentId: realId } } });
    if (dup) await tx.parentLink.delete({ where: { id: l.id } });
    else await tx.parentLink.update({ where: { id: l.id }, data: { studentId: realId } });
  }
  return dropped;
}

type Coded = Pick<StudentProfile, "id" | "acceptedAt" | "parentLinkCode">;

/**
 * Ustoz tarqatgan ota-ona havolasi birlashgandan keyin ham ishlaydi. O'quvchi allaqachon qabul qilingan bo'lsa, o'zi
 * ulashgan havola qoladi; ikkala holda ham ochib qo'yilgan (raqami kutilayotgan) havola qolgan kodga ko'chadi.
 */
export async function keepParentCode(tx: Prisma.TransactionClient, listed: Coded, real: Coded) {
  const [code, old] = real.acceptedAt ? [real.parentLinkCode, listed.parentLinkCode] : [listed.parentLinkCode, real.parentLinkCode];
  await tx.studentProfile.update({ where: { id: real.id }, data: { parentLinkCode: code } });
  await tx.pendingParent.updateMany({ where: { code: { equals: old, mode: "insensitive" } }, data: { code } });
}
