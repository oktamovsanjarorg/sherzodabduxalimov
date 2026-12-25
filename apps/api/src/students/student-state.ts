import { Prisma } from "@onatili/db";
import { studentState, type StudentState } from "@onatili/shared";

type Where = Prisma.StudentProfileWhereInput;

/** To'lovi tasdiqlangan (yoki ustoz bergan) obuna. Bekor qilingani sanalmaydi, muddati tugagani sanaladi: o'quvchi online bo'lib qoladi */
export const paidSubscription = { status: { not: "CANCELLED" } } satisfies Prisma.SubscriptionWhereInput;

/**
 * «O'qishni tugatgan» belgisi (StudentProfile.finishedAt) alohida PR bilan keladi. Qaysi biri oldin chiqsa ham ishlashi uchun
 * ustun borligi Prisma klientidan aniqlanadi: ustun yo'q bo'lsa tugatgan o'quvchi ham yo'q.
 */
const HAS_FINISHED = "finishedAt" in Prisma.StudentProfileScalarFieldEnum;
const finished = (HAS_FINISHED ? { finishedAt: { not: null } } : { id: { in: [] } }) as Where;

const reviewed: Where = { OR: [{ acceptedAt: { not: null } }, { user: { telegramId: null } }] };
const outside: Where[] = [{ groupId: null }, reviewed, { NOT: finished }];

/** Holat bo'yicha baza filtri: studentState() bilan bir xil qoida (test: student-state.e2e) */
export const stateWhere: Record<StudentState, Where> = {
  GROUP: { groupId: { not: null } },
  NEW: { groupId: null, NOT: reviewed },
  FINISHED: { AND: [{ groupId: null }, reviewed, finished] },
  ONLINE: { AND: [...outside, { user: { subscriptions: { some: paidSubscription } } }] },
  NO_GROUP: { AND: [...outside, { user: { subscriptions: { none: paidSubscription } } }] },
};

/** «Barcha o'quvchilar»: guruhdagi, online va guruhsiz. Ko'rib chiqilmagan va tugatganlar kirmaydi */
export const listedWhere: Where = { OR: [stateWhere.GROUP, stateWhere.ONLINE, stateWhere.NO_GROUP] };

/** stateOf() uchun kerakli ustunlar */
export const stateSelect = { groupId: true, acceptedAt: true, ...(HAS_FINISHED ? { finishedAt: true } : {}) } as { groupId: true; acceptedAt: true };

/** O'qilgan yozuvdan holat. subscribed: paidSubscription bo'yicha */
export function stateOf(s: { groupId: string | null; acceptedAt: Date | null }, telegramId: bigint | null, subscribed: boolean): StudentState {
  return studentState({
    inGroup: s.groupId !== null,
    reviewed: s.acceptedAt !== null || telegramId === null,
    finished: !!(s as { finishedAt?: Date | null }).finishedAt,
    subscribed,
  });
}
