import type { Prisma, PrismaClient } from "@onatili/db";
import { revokedReason, type StudentAppPayment, type StudentDetail } from "@onatili/shared";
import { receiptTitle } from "../billing/month-income";

type AppPayment = Prisma.PaymentGetPayload<{ include: { plan: { select: { name: true } } } }>;

/** O'quvchi kartasidagi ilova to'lovi. Bekor qilingani rad etilgan chekdan ajralib turadi */
export const appPaymentView = (p: AppPayment): StudentAppPayment => ({
  id: p.id,
  title: receiptTitle(p),
  kind: p.planId ? "PLAN" : p.isGroupFee ? "GROUP" : "ESSAY",
  amountUzs: p.amountUzs,
  status: p.status,
  revoked: revokedReason(p),
  createdAt: p.createdAt.toISOString(),
});

type Cancelled = NonNullable<StudentDetail["billing"]>["cancelledMonths"];

/** Bekor qilingan guruh to'lovlari: audit yozuvidan (tiklangani Korzinkadan chiqadi, bu esa qoladi) */
export async function cancelledMonths(prisma: Pick<PrismaClient, "auditLog" | "offlinePayment">, studentId: string): Promise<Cancelled> {
  const pays = await prisma.offlinePayment.findMany({ where: { studentId }, select: { id: true } });
  const rows = await prisma.auditLog.findMany({
    where: {
      OR: [
        { entity: "StudentProfile", entityId: studentId, action: "offline.unpaid" },
        { entity: "OfflinePayment", entityId: { in: pays.map((x) => x.id) }, action: "offline.rest-undo" },
      ],
    },
    orderBy: { createdAt: "desc" },
    take: 5,
    select: { meta: true, createdAt: true },
  });
  return rows.flatMap((r) => {
    const m = (r.meta ?? {}) as { month?: unknown; amountUzs?: unknown };
    return typeof m.month === "string" && typeof m.amountUzs === "number" ? [{ month: m.month, amountUzs: m.amountUzs, at: r.createdAt.toISOString() }] : [];
  });
}
