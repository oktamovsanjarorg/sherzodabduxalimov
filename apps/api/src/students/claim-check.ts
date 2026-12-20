import { PrismaService } from "../prisma/prisma.service";

/** Telefon orqali birlashgandan keyin "Bu sizmisiz?" shuncha kun so'raladi; keyin so'ralmaydi */
const CLAIM_CHECK_MS = 30 * 24 * 3600_000;

/**
 * O'quvchi hisobi telefon raqami orqali ustoz ro'yxatidagi yozuvga birlashgan va u hali "bu men" (yoki "men emas") demagan.
 * Holat audit jurnalidan o'qiladi (alohida ustun yo'q): oxirgi yozuv `student.claim` (via: phone) bo'lsa — javob kutilmoqda,
 * `student.claim_answer` bo'lsa — javob berilgan. Shaxsiy havola orqali ulanishda so'ralmaydi: havola shu o'quvchiniki.
 */
export async function claimPending(prisma: PrismaService, userId: string, studentId: string): Promise<boolean> {
  const last = await prisma.auditLog.findFirst({
    where: { entity: "StudentProfile", entityId: studentId, action: { in: ["student.claim", "student.claim_answer"] } },
    orderBy: { createdAt: "desc" },
    select: { action: true, actorId: true, meta: true, createdAt: true },
  });
  if (!last || last.action !== "student.claim" || last.actorId !== userId) return false;
  const via = (last.meta as { via?: unknown } | null)?.via;
  return via === "phone" && Date.now() - last.createdAt.getTime() < CLAIM_CHECK_MS;
}
