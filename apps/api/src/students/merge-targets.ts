import type { Prisma } from "@onatili/db";
import { NAME_MATCH_THRESHOLD, nameMatchScore, type MergeReason, type MergeTarget } from "@onatili/shared";
import { fullName } from "../common/full-name";
import type { PrismaService } from "../prisma/prisma.service";
import { dupKeys } from "./inbox-archive";

const select = {
  id: true,
  group: { select: { name: true } },
  user: { select: { firstName: true, lastName: true, phone: true, telegramId: true, _count: { select: { payments: { where: { status: "APPROVED" } } } } } },
  _count: { select: { attendance: true, offlinePayments: true } },
} satisfies Prisma.StudentProfileSelect;
type Profile = Prisma.StudentProfileGetPayload<{ select: typeof select }>;

const MAX = 3;
const sameName = (a: string, b: string) => {
  const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
  return norm(a) === norm(b);
};

/**
 * Yangi kirgan o'quvchi uchun birlashtirish takliflari, sababi bilan. Ro'yxat bir marta o'qiladi, keyin har bir o'quvchi xotirada solishtiriladi.
 * matchesFor: ustoz qo'lda kiritgan, botga ulanmagan yozuvlar (ismi o'xshash); dupsOf: botdagi boshqa hisob (telefoni yoki ismi bir xil).
 */
export async function mergeFinder(prisma: PrismaService, money: boolean) {
  const all = await prisma.studentProfile.findMany({ where: { user: { role: "STUDENT", isBlocked: false } }, select });
  const target = (p: Profile, reasons: MergeReason[]): MergeTarget => ({
    studentId: p.id,
    name: fullName(p.user),
    groupName: p.group?.name ?? null,
    reasons,
    hasAttendance: p._count.attendance > 0,
    hasPayments: money && p._count.offlinePayments + p.user._count.payments > 0,
  });
  const placeholders = all.filter((p) => p.user.telegramId === null);
  const byKey = new Map<string, Profile[]>();
  for (const p of all) if (p.user.telegramId !== null) for (const k of dupKeys(p.user)) byKey.set(k, [...(byKey.get(k) ?? []), p]);

  return {
    matchesFor: (name: string): MergeTarget[] =>
      placeholders
        .map((p) => ({ p, score: nameMatchScore(name, fullName(p.user)) }))
        .filter((m) => m.score >= NAME_MATCH_THRESHOLD)
        .sort((a, b) => b.score - a.score)
        .slice(0, MAX)
        .map(({ p }) => target(p, [sameName(name, fullName(p.user)) ? "NAME" : "SIMILAR_NAME"])),
    dupsOf: (id: string, u: { firstName: string; lastName: string | null; phone: string | null }): MergeTarget[] => {
      const found = new Map<string, { p: Profile; reasons: MergeReason[] }>();
      for (const k of dupKeys(u))
        for (const p of byKey.get(k) ?? []) {
          if (p.id === id) continue;
          const f = found.get(p.id) ?? { p, reasons: [] };
          f.reasons.push(k.startsWith("p:") ? "PHONE" : "NAME");
          found.set(p.id, f);
        }
      return [...found.values()].slice(0, MAX).map((f) => target(f.p, f.reasons));
    },
  };
}
