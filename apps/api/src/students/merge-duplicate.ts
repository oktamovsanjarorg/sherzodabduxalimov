import type { Prisma } from "@onatili/db";
import { notFinished } from "../billing/finished";
import { binEssays, binPayments, dropAttendance, type Bin } from "./merge-collisions";
import { moveStudentWork } from "./merge-work";

type Side = { userId: string; studentId: string };

/**
 * Bitta o'quvchining ikki Telegram hisobi: `drop` dagi hamma narsa `keep` ga ko'chadi, so'ng `drop` o'chiriladi.
 * Placeholder birlashtirishdan farqi: to'qnashuvda `keep` (o'quvchi hozir foydalanayotgan hisob) ustun,
 * ism-familiya va guruh ham `keep` niki; Telegram'ga xos yozuvlar (urinishlar, darslar, yozishma) ham ko'chadi.
 */
export async function mergeDuplicate(tx: Prisma.TransactionClient, keep: Side, drop: Side, bin: Bin) {
  const attendance = await dropCollisions(tx, keep, drop, bin);
  await tx.attendance.updateMany({ where: { studentId: drop.studentId }, data: { studentId: keep.studentId } });
  await tx.offlinePayment.updateMany({ where: { studentId: drop.studentId }, data: { studentId: keep.studentId } });
  await moveParentLinks(tx, keep, drop);
  await tx.subscription.updateMany({ where: { userId: drop.userId }, data: { userId: keep.userId } });
  await tx.payment.updateMany({ where: { userId: drop.userId }, data: { userId: keep.userId } });
  await tx.attempt.updateMany({ where: { userId: drop.userId }, data: { userId: keep.userId } });
  await tx.chatMessage.updateMany({ where: { userId: drop.userId }, data: { userId: keep.userId } });
  await tx.lessonProgress.updateMany({ where: { userId: drop.userId }, data: { userId: keep.userId } });
  await tx.trialUse.updateMany({ where: { userId: drop.userId }, data: { userId: keep.userId } });
  await tx.announcementRecipient.updateMany({ where: { userId: drop.userId }, data: { userId: keep.userId } });
  await moveStudentWork(tx, drop, keep, bin);
  await mergeProfile(tx, keep, drop);
  // Korzinkadagi yozuvlar ham qoladigan hisobga qaraydi: aks holda ular keyin tiklanmaydi
  await bin.trash.repoint(tx, [
    [drop.studentId, keep.studentId],
    [drop.userId, keep.userId],
  ]);
  return { attendance };
}

/** Ota-ona ikkala hisobga ham ulangan bo'lsa bittasi qoladi: tasdiqlangani (APPROVED) yo'qolmaydi */
async function moveParentLinks(tx: Prisma.TransactionClient, keep: Side, drop: Side) {
  const links = await tx.parentLink.findMany({ where: { studentId: drop.studentId } });
  for (const l of links) {
    const dup = await tx.parentLink.findUnique({ where: { parentId_studentId: { parentId: l.parentId, studentId: keep.studentId } } });
    const moveDrop = !dup || (l.status === "APPROVED" && dup.status !== "APPROVED");
    if (dup && moveDrop) await tx.parentLink.delete({ where: { id: dup.id } });
    if (moveDrop) await tx.parentLink.update({ where: { id: l.id }, data: { studentId: keep.studentId } });
    else await tx.parentLink.delete({ where: { id: l.id } });
  }
}

/** `keep` ustun: `drop` dagi bir kun/oy/dars/esse bo'yicha takror yozuvlar oldindan olinadi (to'lov va esse korzinkaga) */
async function dropCollisions(tx: Prisma.TransactionClient, keep: Side, drop: Side, bin: Bin) {
  const days = await tx.attendance.findMany({ where: { studentId: keep.studentId }, select: { date: true } });
  const attendance = await dropAttendance(
    tx,
    drop.studentId,
    days.map((d) => d.date),
  );
  const months = await tx.offlinePayment.findMany({ where: { studentId: keep.studentId }, select: { month: true } });
  await binPayments(
    tx,
    bin,
    drop.studentId,
    months.map((m) => m.month),
  );
  const lessons = await tx.lessonProgress.findMany({ where: { userId: keep.userId }, select: { lessonId: true } });
  if (lessons.length) await tx.lessonProgress.deleteMany({ where: { userId: drop.userId, lessonId: { in: lessons.map((l) => l.lessonId) } } });
  const trials = await tx.trialUse.findMany({ where: { userId: keep.userId }, select: { kind: true } });
  if (trials.length) await tx.trialUse.deleteMany({ where: { userId: drop.userId, kind: { in: trials.map((t) => t.kind) } } });
  const ann = await tx.announcementRecipient.findMany({ where: { userId: keep.userId }, select: { announcementId: true } });
  if (ann.length) await tx.announcementRecipient.deleteMany({ where: { userId: drop.userId, announcementId: { in: ann.map((a) => a.announcementId) } } });
  const essays = await tx.essay.findMany({ where: { userId: keep.userId, batchId: { not: null } }, select: { batchId: true } });
  const batchIds = essays.flatMap((e) => (e.batchId ? [e.batchId] : []));
  await binEssays(tx, bin, drop.userId, batchIds);
  // moveStudentWork qo'shimcha ma'lumotni drop'dan ustiga yozadi: keep'da borlari drop'da ham shu qiymatga keltiriladi
  const k = await tx.studentProfile.findUniqueOrThrow({ where: { id: keep.studentId }, select: { birthDate: true, school: true, address: true, note: true } });
  const kept = Object.fromEntries(Object.entries(k).filter(([, v]) => v !== null));
  if (Object.keys(kept).length) await tx.studentProfile.update({ where: { id: drop.studentId }, data: kept });
  return attendance;
}

/** Guruh, boshlagan sana, narx va kirish rejimi: keep'da bo'sh bo'lsa drop'dan */
async function mergeProfile(tx: Prisma.TransactionClient, keep: Side, drop: Side) {
  const [k, d] = await Promise.all([keep, drop].map((s) => tx.studentProfile.findUniqueOrThrow({ where: { id: s.studentId } })));
  if (!k || !d) return;
  const groupId = k.groupId ?? d.groupId;
  await tx.studentProfile.update({
    where: { id: k.id },
    data: {
      groupId,
      mode: groupId ? "OFFLINE" : k.mode,
      acceptedAt: k.acceptedAt ?? d.acceptedAt,
      startedOn: k.startedOn ?? d.startedOn,
      feeUzs: k.feeUzs ?? d.feeUzs,
      ...(groupId ? notFinished : k.finishedAt ? {} : { finishedAt: d.finishedAt, finishedGroupId: d.finishedGroupId }),
      ...(k.accessMode === "AUTO" && d.accessMode !== "AUTO" ? { accessMode: d.accessMode } : {}),
    },
  });
  const [ku, du] = await Promise.all([keep, drop].map((s) => tx.user.findUniqueOrThrow({ where: { id: s.userId } })));
  await tx.user.delete({ where: { id: drop.userId } });
  if (ku && du && !ku.phone && du.phone) await tx.user.update({ where: { id: keep.userId }, data: { phone: du.phone } });
}
