import { PrismaClient } from "@onatili/db";
import { E2E_TG_MAX, E2E_TG_MIN } from "./telegram";

/** Brauzer testlari yaratgan foydalanuvchilarni (audit yozuvlari bilan) o'chiradi */
export default async function teardown() {
  const prisma = new PrismaClient();
  try {
    const where = { telegramId: { gte: BigInt(E2E_TG_MIN), lt: BigInt(E2E_TG_MAX) } };
    const users = await prisma.user.findMany({ where, select: { id: true } });
    await prisma.auditLog.deleteMany({ where: { actorId: { in: users.map((u) => u.id) } } });
    await prisma.user.deleteMany({ where });
    // entry.spec.ts: "Bu sizmisiz?" uchun ustoz ro'yxatiga kiritilgan guruhlar va birlashmay qolgan yozuvlar
    await prisma.user.deleteMany({ where: { telegramId: null, student: { group: { name: { startsWith: "E2E-claim " } } } } });
    await prisma.group.deleteMany({ where: { name: { startsWith: "E2E-claim " } } });
    // parent.ts: ota-ona testlari uchun ochilgan guruhlar (o'quvchilari yuqorida o'chgan)
    await prisma.group.deleteMany({ where: { name: { startsWith: "E2E-parent " } } });
    // entry.spec.ts: ochilgan, lekin raqam ulashilmagan ota-ona havolalari
    await prisma.pendingParent.deleteMany({ where });
    // admin-mobile.spec.ts import qilgan skaner testi
    await prisma.externalTest.deleteMany({ where: { code: { startsWith: "E2EMOBILE" } } });
  } finally {
    await prisma.$disconnect();
  }
}
