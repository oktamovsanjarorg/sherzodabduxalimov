import type { EssayTopic } from "@onatili/shared";
import type { PrismaService } from "../prisma/prisma.service";

const DAY = 86_400_000;
/** Mavzu shuncha kungacha taklif qilinadi */
const TOPIC_DAYS = 60;
const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

/**
 * Ustoz bergan mavzular: o'quvchi guruhiga berilgan guruh esselari (eng yangisi birinchi, takrorsiz).
 * Mavzu sir emas (darsda aytilgan), shuning uchun e'lon qilinmagan guruh essesi ham chiqadi; baho esa chiqmaydi
 */
export async function essayTopics(prisma: PrismaService, userId: string): Promise<EssayTopic[]> {
  const sp = await prisma.studentProfile.findUnique({ where: { userId }, select: { groupId: true } });
  if (!sp?.groupId) return [];
  const [batches, mine] = await Promise.all([
    prisma.essayBatch.findMany({
      where: { groupId: sp.groupId, createdAt: { gte: new Date(Date.now() - TOPIC_DAYS * DAY) } },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { prompt: true, createdAt: true, essays: { where: { userId }, select: { id: true } } },
    }),
    // O'zi yuborganlari: qoralama hisobga kirmaydi
    prisma.essay.findMany({
      where: { userId, enteredById: null, status: { not: "DRAFT" } },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { prompt: true },
    }),
  ]);
  const sent = new Set(mine.map((e) => norm(e.prompt)));
  const seen = new Set<string>();
  const out: EssayTopic[] = [];
  for (const b of batches) {
    const key = norm(b.prompt);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ prompt: b.prompt, source: "GROUP_ESSAY", date: b.createdAt.toISOString(), written: b.essays.length > 0 || sent.has(key) });
  }
  return out.slice(0, 8);
}
