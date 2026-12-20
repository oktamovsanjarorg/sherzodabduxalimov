import type { GradingPace } from "@onatili/shared";
import { tashkentToday } from "@onatili/shared";
import type { PrismaService } from "../../prisma/prisma.service";

/** Baholashni bildiradigan audit yozuvlari: erkin va guruh essesi, ilovadagi sinov essesi, qog'oz sinov yozma ishi */
const ACTIONS = ["essay.review", "external.essay.confirm"];
const WINDOW_DAYS = 14;
/** Ketma-ket ikki baho orasi shundan uzun bo'lsa, bu tanaffus: bitta ishga ketgan vaqtga qo'shilmaydi */
const MAX_GAP_SEC = 15 * 60;

/** Ketma-ket baholar orasidagi yaqin masofalar: bitta xodimning bitta ishga ketgan vaqti */
export function gaps(times: readonly Date[]): number[] {
  const sorted = [...times].sort((a, b) => a.getTime() - b.getTime());
  const out: number[] = [];
  for (let i = 1; i < sorted.length; i++) {
    const d = ((sorted[i] as Date).getTime() - (sorted[i - 1] as Date).getTime()) / 1000;
    if (d > 0 && d <= MAX_GAP_SEC) out.push(d);
  }
  return out;
}

/** «Bugun baholandi» va bitta ishga ketgan o'rtacha vaqt: hammasi audit jurnalidan (R-10 xavfini kuzatish) */
export async function gradingPace(prisma: PrismaService): Promise<GradingPace> {
  const dayStart = new Date(`${tashkentToday()}T00:00:00+05:00`);
  const since = new Date(dayStart.getTime() - WINDOW_DAYS * 86_400_000);
  const rows = await prisma.auditLog.findMany({
    where: { action: { in: ACTIONS }, createdAt: { gte: since }, actorId: { not: null } },
    select: { actorId: true, createdAt: true, actor: { select: { firstName: true, lastName: true } } },
    orderBy: { createdAt: "asc" },
    take: 20_000,
  });
  const by = new Map<string, { name: string; times: Date[] }>();
  for (const r of rows) {
    const id = r.actorId as string;
    const e = by.get(id) ?? { name: [r.actor?.firstName, r.actor?.lastName].filter(Boolean).join(" "), times: [] };
    e.times.push(r.createdAt);
    by.set(id, e);
  }
  const all = [...by.values()].flatMap((e) => gaps(e.times));
  const byStaff = [...by.values()]
    .map((e) => ({ name: e.name, count: e.times.filter((t) => t >= dayStart).length }))
    .filter((e) => e.count > 0)
    .sort((a, b) => b.count - a.count);
  return {
    gradedToday: byStaff.reduce((n, e) => n + e.count, 0),
    byStaff,
    avgSeconds: all.length >= 5 ? Math.round(all.reduce((s, x) => s + x, 0) / all.length) : null,
    sample: all.length,
  };
}
