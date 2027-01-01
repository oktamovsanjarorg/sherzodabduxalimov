import { ConflictException } from "@nestjs/common";
import type { OfflinePaymentPart, Prisma } from "@onatili/db";
import { formatSum, monthTitle } from "@onatili/shared";

type Tx = Prisma.TransactionClient;
type Saved = Omit<OfflinePaymentPart, "paidOn" | "createdAt"> & { paidOn: string; createdAt: string };

/** Bo'lib to'langan oydan olingan bitta pul Korzinkaga (yozuvning o'zi joyida qoladi, shuning uchun umumiy kaskad yo'li yaramaydi) */
export async function trashPart(tx: Tx, actorId: string, p: { month: string; student: { user: Name } }, part: OfflinePaymentPart) {
  const actor = await tx.user.findUnique({ where: { id: actorId }, select: { firstName: true, lastName: true } });
  await tx.trashItem.create({
    data: {
      kind: "OFFLINE_PART",
      entityId: part.id,
      title: `${join(p.student.user)} — ${monthTitle(p.month)} uchun olingan pul (${formatSum(part.amountUzs)} soʻm)`,
      payload: { OfflinePaymentPart: [JSON.parse(JSON.stringify(part)) as Prisma.InputJsonObject] },
      rows: 1,
      deletedById: actorId,
      deletedBy: actor && join(actor),
      purgeAt: new Date("9999-12-31T00:00:00Z"),
    },
  });
}

/** Tiklash: pul o'z oyiga qaytadi va jami summaga qo'shiladi */
export async function restorePart(tx: Tx, payload: unknown) {
  const [part] = (payload as { OfflinePaymentPart: Saved[] }).OfflinePaymentPart;
  if (!part) return;
  await tx.$queryRaw`SELECT "id" FROM "OfflinePayment" WHERE "id" = ${part.paymentId} FOR UPDATE`;
  const p = await tx.offlinePayment.findUnique({ where: { id: part.paymentId }, include: { _count: { select: { parts: true } } } });
  if (!p) throw new ConflictException("Tiklab boʻlmadi: bu oyning toʻlovi ham olib tashlangan. Avval uni tiklang");
  if (p.priceUzs && p.amountUzs >= p.priceUzs) throw new ConflictException("Tiklab boʻlmadi: bu oy allaqachon toʻliq toʻlangan (pul qayta yozilgan)");
  // Yozuvda bitta pul qolgan: u ham bo'lakka aylanadi
  if (!p._count.parts)
    await tx.offlinePaymentPart.create({
      data: {
        paymentId: p.id,
        amountUzs: p.amountUzs,
        paidOn: p.paidOn ?? p.createdAt,
        note: p.note,
        markedById: p.markedById,
        receiptKey: p.receiptKey,
        createdAt: p.createdAt,
      },
    });
  await tx.offlinePaymentPart.create({ data: { ...part, paidOn: new Date(part.paidOn), createdAt: new Date(part.createdAt) } });
  const amountUzs = p.amountUzs + part.amountUzs;
  await tx.offlinePayment.update({ where: { id: p.id }, data: { amountUzs, rest: p.priceUzs && p.priceUzs > amountUzs ? "WAIT" : null } });
  await acceptReceipts(tx, [part.receiptKey]);
}

/** Butun oy tiklandi: puli yozilgan chek «kutmoqda» bo'lib qolmaydi */
export async function closeRestoredReceipts(tx: Tx, payload: Record<string, Record<string, unknown>[]>) {
  const rows = [...(payload.OfflinePayment ?? []), ...(payload.OfflinePaymentPart ?? [])] as { receiptKey?: string | null }[];
  await acceptReceipts(
    tx,
    rows.map((r) => r.receiptKey),
  );
}

async function acceptReceipts(tx: Tx, keys: (string | null | undefined)[]) {
  const ids = keys.flatMap((k) => (k?.startsWith("chat:") ? [k.slice("chat:".length)] : []));
  if (ids.length) await tx.chatReceipt.updateMany({ where: { id: { in: ids }, status: "PENDING" }, data: { status: "ACCEPTED" } });
}

type Name = { firstName: string; lastName: string | null };
const join = (u: Name) => [u.firstName, u.lastName].filter(Boolean).join(" ");
