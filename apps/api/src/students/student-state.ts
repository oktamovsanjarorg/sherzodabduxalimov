import type { Prisma } from "@onatili/db";
import { studentState, type StudentState } from "@onatili/shared";
import { finishedSelect, finishedWhere, isFinished } from "../billing/finished";

type Where = Prisma.StudentProfileWhereInput;

/** To'lovi tasdiqlangan (yoki ustoz bergan) obuna. Bekor qilingani sanalmaydi, muddati tugagani sanaladi: o'quvchi online bo'lib qoladi */
export const paidSubscription = { status: { not: "CANCELLED" } } satisfies Prisma.SubscriptionWhereInput;

const reviewed: Where = { OR: [{ acceptedAt: { not: null } }, { user: { telegramId: null } }] };
const outside: Where[] = [{ groupId: null }, reviewed, { NOT: finishedWhere }];

/** Holat bo'yicha baza filtri: studentState() bilan bir xil qoida (test: student-state.e2e) */
export const stateWhere: Record<StudentState, Where> = {
  GROUP: { groupId: { not: null } },
  NEW: { groupId: null, NOT: reviewed },
  FINISHED: { AND: [reviewed, finishedWhere] },
  ONLINE: { AND: [...outside, { user: { subscriptions: { some: paidSubscription } } }] },
  NO_GROUP: { AND: [...outside, { user: { subscriptions: { none: paidSubscription } } }] },
};

/** «Barcha o'quvchilar»: guruhdagi, online va guruhsiz. Ko'rib chiqilmagan va tugatganlar kirmaydi */
export const listedWhere: Where = { OR: [stateWhere.GROUP, stateWhere.ONLINE, stateWhere.NO_GROUP] };

/** stateOf() uchun kerakli ustunlar */
export const stateSelect = { acceptedAt: true, ...finishedSelect } satisfies Prisma.StudentProfileSelect;

/** O'qilgan yozuvdan holat. subscribed: paidSubscription bo'yicha */
export function stateOf(
  s: { groupId: string | null; acceptedAt: Date | null; finishedAt: Date | null },
  telegramId: bigint | null,
  subscribed: boolean,
): StudentState {
  return studentState({
    inGroup: s.groupId !== null,
    reviewed: s.acceptedAt !== null || telegramId === null,
    finished: isFinished(s),
    subscribed,
  });
}
