import type { Prisma } from "@onatili/db";

/** Ota-ona havolasidagi kod kimniki: hozirgi yoki birlashtirilgan hisobdan qolgan kod */
export function byParentCode(raw: string): Prisma.StudentProfileWhereInput {
  const code = raw.toUpperCase();
  return { OR: [{ parentLinkCode: code }, { oldParentCodes: { has: code } }] };
}
