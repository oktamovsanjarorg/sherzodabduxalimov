import type { Prisma } from "@onatili/db";
import { formatSum } from "@onatili/shared";
import { fullName } from "../common/full-name";
import type { TrashService } from "../trash/trash.service";

/** Birlashtirishda ortiqcha chiqqan yozuv qayerga va kim nomidan olinadi */
export interface Bin {
  trash: TrashService;
  actorId: string | null;
}

/** Ikkala hisobda ham bor oyning ortiqcha to'lovi o'chib ketmaydi: korzinkaga tushadi, ustoz ko'radi va tiklay oladi */
export async function binPayments(tx: Prisma.TransactionClient, bin: Bin, studentId: string, months: string[]) {
  if (!months.length) return;
  const rows = await tx.offlinePayment.findMany({
    where: { studentId, month: { in: months } },
    select: { id: true, month: true, amountUzs: true, student: { select: { user: { select: { firstName: true, lastName: true } } } } },
  });
  for (const p of rows) {
    const title = `${fullName(p.student.user)} — ${p.month} toʻlovi${p.amountUzs ? ` (${formatSum(p.amountUzs)} soʻm)` : ""}, birlashtirilgan hisobdan`;
    await bin.trash.removeIn(tx, { kind: "OFFLINE_PAYMENT", id: p.id, title, actorId: bin.actorId });
  }
}

/** Bitta guruh essesiga ikkala hisobda ham esse bo'lsa, ortiqchasi korzinkaga tushadi */
export async function binEssays(tx: Prisma.TransactionClient, bin: Bin, userId: string, batchIds: string[]) {
  if (!batchIds.length) return;
  const rows = await tx.essay.findMany({
    where: { userId, batchId: { in: batchIds } },
    select: { id: true, prompt: true, user: { select: { firstName: true, lastName: true } } },
  });
  for (const e of rows) {
    const title = `${fullName(e.user)} essesi: «${e.prompt.slice(0, 60)}», birlashtirilgan hisobdan`;
    await bin.trash.removeIn(tx, { kind: "ESSAY", id: e.id, title, actorId: bin.actorId });
  }
}

/** Ikkala hisobda ham bor kunning ortiqcha davomati olinadi; nima bo'lgani birlashtirish yozuvida qoladi */
export async function dropAttendance(tx: Prisma.TransactionClient, studentId: string, dates: Date[]) {
  if (!dates.length) return [];
  const where = { studentId, date: { in: dates } };
  const rows = await tx.attendance.findMany({ where, select: { date: true, status: true, grade: true, note: true } });
  await tx.attendance.deleteMany({ where });
  return rows.map((r) => ({ ...r, date: r.date.toISOString().slice(0, 10) }));
}
