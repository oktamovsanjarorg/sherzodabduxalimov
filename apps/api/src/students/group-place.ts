import type { Prisma } from "@onatili/db";
import { tashkentToday } from "@onatili/shared";

type Tx = Pick<Prisma.TransactionClient, "group">;
interface Place {
  groupId: string | null;
  startedOn: Date | null;
  invitedGroupId: string | null;
  finishedAt: Date | null;
}

/**
 * Ustoz kiritgan yozuv (listed) botdagi hisobga (real) birlashganda qaysi guruhda qoladi. Ustoz yozgan guruh ustun;
 * ikkalasi ham guruhsiz bo'lsa va o'quvchi guruh havolasidan kelgan bo'lsa (havola hali yoqilgan), shu guruhga tushadi.
 * O'qishni tugatgan yozuv havola bilan o'zi qaytmaydi: ustozga xabar boradi (GroupInviteService.settle).
 */
export async function mergedPlace(tx: Tx, listed: Place, real: Place) {
  const own = listed.groupId ?? real.groupId;
  const invited =
    !own && !listed.finishedAt && real.invitedGroupId
      ? await tx.group.findFirst({ where: { id: real.invitedGroupId, isActive: true, inviteCode: { not: null } }, select: { id: true } })
      : null;
  const groupId = own ?? invited?.id ?? null;
  return {
    groupId,
    invitedGroupId: !own && listed.finishedAt ? real.invitedGroupId : null,
    mode: groupId ? ("OFFLINE" as const) : ("ONLINE" as const),
    startedOn: listed.startedOn ?? real.startedOn ?? (invited ? new Date(`${tashkentToday()}T00:00:00Z`) : null),
  };
}

/** Ustozga boradigan kartadagi guruh tugmalari (ko'pi bilan 6 ta): o'quvchi havolasidan kelgan guruh birinchi */
export async function reviewGroups(prisma: Tx, invited: { id: string; name: string; isActive: boolean } | null) {
  const where = { isActive: true, ...(invited ? { id: { not: invited.id } } : {}) };
  const others = await prisma.group.findMany({ where, orderBy: { name: "asc" }, take: 6, select: { id: true, name: true } });
  return (invited?.isActive ? [invited, ...others] : others).slice(0, 6);
}
