import type { Prisma, PrismaClient } from "@onatili/db";
import type { StudentTag } from "@onatili/shared";
import { overdueStudents } from "../billing/overdue";
import { stateWhere } from "./student-state";

type Where = Prisma.StudentProfileWhereInput;

/**
 * Belgi bo'yicha baza filtri (biri mos kelsa yetadi): e'lon auditoriyasi va Xabarlar ro'yxati shu yerdan oladi.
 * `accepted`: qarzdor va ota-onasi yo'qlarga qo'shiladigan shart; yangi kelgan va botga kirmaganlarda u ma'nosiz.
 */
export async function tagsWhere(prisma: PrismaClient, tags: readonly StudentTag[], accepted: Where = {}): Promise<Where> {
  const debtors = tags.includes("DEBTOR") ? (await overdueStudents(prisma)).map((s) => s.id) : [];
  const where: Record<StudentTag, Where> = {
    DEBTOR: { AND: [{ id: { in: debtors } }, accepted] },
    NO_PARENT: { AND: [{ parents: { none: { status: "APPROVED" } } }, accepted] },
    NEW: stateWhere.NEW,
    NOT_ON_BOT: { user: { telegramId: null } },
  };
  return { OR: tags.map((t) => where[t]) };
}
