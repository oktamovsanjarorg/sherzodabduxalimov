import type { Prisma } from "@onatili/db";
import type { ChildView } from "@onatili/shared";
import { paidSubscription, stateOf } from "../students/student-state";

/** Farzandning guruhi yoki holatini aytish uchun kerakli ustunlar (ism bilan) */
export const childPlaceSelect = {
  groupId: true,
  acceptedAt: true,
  group: { select: { name: true } },
  user: { select: { firstName: true, lastName: true, telegramId: true, subscriptions: { where: paidSubscription, take: 1, select: { id: true } } } },
} satisfies Prisma.StudentProfileSelect;

type Child = Prisma.StudentProfileGetPayload<{ select: typeof childPlaceSelect }>;

export const childPlaceOf = (s: Child): Pick<ChildView, "groupName" | "online"> => ({
  groupName: s.group?.name ?? null,
  online: stateOf(s, s.user.telegramId, s.user.subscriptions.length > 0) === "ONLINE",
});
