import type { Prisma, PrismaClient } from "@onatili/db";

/**
 * AppSetting kalitini bir marta egallaydi: yozildi — true, allaqachon bor — false.
 * ON CONFLICT DO NOTHING: takror urinish Postgres jurnalida xato qoldirmaydi (create + P2002 ushlash qoldirar edi).
 */
export async function claimSetting(prisma: PrismaClient, key: string, value: Prisma.InputJsonValue) {
  const { count } = await prisma.appSetting.createMany({ data: [{ key, value }], skipDuplicates: true });
  return count > 0;
}
