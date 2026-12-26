import type { Prisma, PrismaClient } from "@onatili/db";

type Db = Pick<Prisma.TransactionClient, "chatReceipt" | "offlinePayment">;

/** Qaysi botdagi chekdan yozilgani: to'lov yozuvi yoki uning bo'lagidagi `receiptKey` */
export const chatReceiptKey = (id: string) => `chat:${id}`;
export const paidByReceipt = (receiptKey: string): Prisma.OfflinePaymentWhereInput => ({ OR: [{ receiptKey }, { parts: { some: { receiptKey } } }] });

/** Chekdan yozilgan pul to'liq bekor qilindi: chek yana kutayotganlar ro'yxatiga qaytadi, yo'qolib qolmaydi */
export async function reopenChatReceipt(db: Db, receiptKey: string | null | undefined) {
  if (!receiptKey?.startsWith("chat:") || (await db.offlinePayment.count({ where: paidByReceipt(receiptKey) }))) return;
  const id = receiptKey.slice("chat:".length);
  await db.chatReceipt.updateMany({ where: { id, status: "ACCEPTED" }, data: { status: "PENDING", reviewedById: null, reviewedAt: null } });
}

const waiting: Prisma.ChatMessageListRelationFilter = { some: { receipt: { status: "PENDING" } } };
/** Cheki (o'ziniki yoki ota-onasiniki) botga kelgan, hali ko'rilmagan o'quvchi: unga qarz eslatmasi bormaydi */
export const sentChatReceipt: Prisma.StudentProfileWhereInput = {
  OR: [{ user: { chatMessages: waiting } }, { parents: { some: { status: "APPROVED", parent: { chatMessages: waiting } } } }],
};

/** Ustoz ko'rishi kerak bo'lgan hamma chek: ilovadan va botdan. «Bugun», menyu belgisi va maslahat bir xil son ko'rsatadi */
export async function waitingReceipts(prisma: Pick<PrismaClient, "payment" | "chatReceipt">): Promise<number> {
  const [app, bot] = await Promise.all([prisma.payment.count({ where: { status: "PENDING" } }), prisma.chatReceipt.count({ where: { status: "PENDING" } })]);
  return app + bot;
}
