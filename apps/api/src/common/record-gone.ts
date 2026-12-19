/** Prisma P2025 ("Record to update not found"): ish navbatda turganda yozuv o'chirilgan. Boshqa xatolar yutilmaydi. */
export function isRecordGone(e: unknown): boolean {
  return typeof e === "object" && e !== null && (e as { code?: unknown }).code === "P2025";
}
