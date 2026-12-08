import type { Prisma } from "@onatili/db";

/** O'quvchining o'zi yoki ustoz tasdiqlagan ota-onasi: natija sahifasi, esse varog'i va ovozli izohni ko'ra oladi */
export const selfOrParent = (userId: string) =>
  ({ OR: [{ userId }, { parents: { some: { parentId: userId, status: "APPROVED" } } }] }) satisfies Prisma.StudentProfileWhereInput;
