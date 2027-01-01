import type { Prisma } from "@onatili/db";

/** Bitta sinovning ballarini bir vaqtda faqat bitta amal yozadi: kalit tuzatish va esse balli bir-birining ustidan eski ball bilan yozmasin */
export const lockTest = (tx: Prisma.TransactionClient, testId: string) => tx.$queryRaw`SELECT "id" FROM "ExternalTest" WHERE "id" = ${testId} FOR UPDATE`;
