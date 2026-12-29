import type { PrismaClient } from "@onatili/db";
import { nameTokens } from "@onatili/shared";
import { fullName } from "../common/full-name";

interface Named {
  firstName: string;
  lastName: string | null;
}

/** Qisqa yozilgan ism to'liqrog'iga sig'adimi: «Ali» va «Karimov Alisher» — ha, «Ali Karimov» va «Vali Karimov» — yo'q */
export function sameNames(a: string, b: string) {
  const [short, long] = [nameTokens(a), nameTokens(b)].sort((x, y) => x.length - y.length) as [string[], string[]];
  const near = (x: string, y: string) => x === y || (Math.min(x.length, y.length) >= 3 && (x.startsWith(y) || y.startsWith(x)));
  return short.length > 0 && short.every((x) => long.some((y) => near(x, y)));
}

/**
 * Aka-uka bitta telefondan kirsa: hisob allaqachon ustoz tasdiqlagan BOSHQA o'quvchiniki.
 * Bunday hisobga ikkinchi o'quvchining yozuvi qo'shilmaydi, aks holda birinchisining ismi, guruhi va to'lovlari almashib ketadi.
 */
export async function belongsToOther(prisma: Pick<PrismaClient, "studentProfile">, account: Named & { id: string; nameLocked: boolean }, listed: Named) {
  if (!account.nameLocked) return false;
  const sp = await prisma.studentProfile.findUnique({ where: { userId: account.id }, select: { acceptedAt: true, groupId: true } });
  return !!sp && !!(sp.acceptedAt || sp.groupId) && !sameNames(fullName(account), fullName(listed));
}
