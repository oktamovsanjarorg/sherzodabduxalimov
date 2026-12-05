import type { Prisma } from "@onatili/db";

/**
 * O'quvchi o'z essesini qachon ko'radi: o'zi yuborgan esse — doim; ustoz kiritgani — ustoz baholagach;
 * guruh essesi — ustoz baholagan va guruh essesi «E'lon qilish» bilan ochilgan bo'lsa
 */
export const visibleToStudent = {
  OR: [{ enteredById: null }, { reviews: { some: { source: "TEACHER" } }, OR: [{ batchId: null }, { batch: { publishedAt: { not: null } } }] }],
} satisfies Prisma.EssayWhereInput;
