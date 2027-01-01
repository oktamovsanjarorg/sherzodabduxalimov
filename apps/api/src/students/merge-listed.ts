import type { Prisma, StudentProfile } from "@onatili/db";
import { binPayments, dropAttendance, moveParentLinks, type Bin } from "./merge-collisions";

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
  await moveParentLinks(tx, realId, listedId);
  return dropped;
}

type Coded = Pick<StudentProfile, "id" | "acceptedAt" | "parentLinkCode" | "oldParentCodes">;

/**
 * Ustoz tarqatgan ota-ona havolasi birlashgandan keyin ham ishlaydi. O'quvchi allaqachon qabul qilingan bo'lsa, o'zi
 * ulashgan havola qoladi; ikkinchisi ham oldParentCodes orqali ishlayveradi; ikkala holda ham ochib qo'yilgan (raqami kutilayotgan) havola qolgan kodga ko'chadi.
 */
export async function keepParentCode(tx: Prisma.TransactionClient, listed: Coded, real: Coded) {
  const [code, old] = real.acceptedAt ? [real.parentLinkCode, listed.parentLinkCode] : [listed.parentLinkCode, real.parentLinkCode];
  const oldParentCodes = [...new Set([...real.oldParentCodes, ...listed.oldParentCodes, old])];
  await tx.studentProfile.update({ where: { id: real.id }, data: { parentLinkCode: code, oldParentCodes } });
  await tx.pendingParent.updateMany({ where: { code: { equals: old, mode: "insensitive" } }, data: { code } });
}
