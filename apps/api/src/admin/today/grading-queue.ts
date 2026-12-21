import type { GradingQueue, GradingSource } from "@onatili/shared";
import type { PrismaService } from "../../prisma/prisma.service";

const DAY = 86_400_000;
/** E'lon qilinmagan, kutayotgan ishi yo'q guruh essesi shuncha kun navbatda turadi (varaqlar hali yuklanmagan bo'lishi mumkin) */
const IDLE_BATCH_DAYS = 30;
/** Bitta manbadan navbatga shuncha id beriladi (keyingisiga o'tish uchun yetadi) */
const MAX_IDS = 200;
const TEACHER = { source: "TEACHER" as const };

type Counted = Exclude<GradingSource, { kind: "MOCK" }>;
interface Item {
  id: string;
  since: Date;
}

/** Eng eski kutayotgan ish birinchi */
function counts(waiting: Item[], done: number, noPages: number) {
  const sorted = [...waiting].sort((a, b) => a.since.getTime() - b.since.getTime());
  const first = sorted[0];
  return {
    waiting: waiting.length,
    done,
    noPages,
    oldestAt: first?.since.toISOString() ?? null,
    nextId: first?.id ?? null,
    ids: sorted.slice(0, MAX_IDS).map((x) => x.id),
  };
}

/** Qog'oz sinov yozma ishi: varag'i yuklangan, ball hali kiritilmagan. Faqat Milliy shkaladagi natijalar (test bali bor) */
async function tests(prisma: PrismaService): Promise<Counted[]> {
  const rows = await prisma.externalTest.findMany({
    where: { results: { some: { testScore: { not: null }, essayScore: null } } },
    orderBy: [{ takenAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
    take: 30,
    select: {
      id: true,
      title: true,
      takenAt: true,
      essayPublishedAt: true,
      results: { where: { testScore: { not: null } }, select: { id: true, essayScore: true, essay: { select: { imageUrls: true, createdAt: true } } } },
    },
  });
  return rows.map((t) => {
    const open = t.results.filter((r) => r.essayScore === null);
    const waiting = open.flatMap((r) => (r.essay?.imageUrls.length ? [{ id: r.id, since: r.essay.createdAt }] : []));
    return {
      kind: "TEST",
      id: t.id,
      title: t.title,
      date: t.takenAt?.toISOString() ?? null,
      published: t.essayPublishedAt !== null,
      ...counts(waiting, t.results.length - open.length, open.length - waiting.length),
    };
  });
}

/** Guruh essesi: varag'i (yoki matni) bor, ustoz hali baholamagan */
async function groupEssays(prisma: PrismaService): Promise<Counted[]> {
  const rows = await prisma.essayBatch.findMany({
    where: {
      OR: [{ essays: { some: { reviews: { none: TEACHER } } } }, { publishedAt: null, createdAt: { gte: new Date(Date.now() - IDLE_BATCH_DAYS * DAY) } }],
    },
    orderBy: { createdAt: "desc" },
    take: 30,
    select: {
      id: true,
      prompt: true,
      groupId: true,
      groupName: true,
      createdAt: true,
      publishedAt: true,
      group: { select: { _count: { select: { students: { where: { user: { role: "STUDENT" } } } } } } },
      essays: {
        select: {
          id: true,
          imageUrls: true,
          text: true,
          createdAt: true,
          user: { select: { student: { select: { groupId: true } } } },
          reviews: { where: TEACHER, select: { id: true } },
        },
      },
    },
  });
  return rows.map((b) => {
    const ready = b.essays.filter((e) => e.imageUrls.length || e.text);
    const waiting = ready.filter((e) => !e.reviews.length).map((e) => ({ id: e.id, since: e.createdAt }));
    // Guruhdan chiqib ketgan, lekin essesi kiritilganlar ham sanaladi (guruh essesi ro'yxatidagi qoida)
    const left = b.essays.filter((e) => !b.groupId || e.user.student?.groupId !== b.groupId).length;
    const students = (b.group?._count.students ?? 0) + left;
    return {
      kind: "GROUP_ESSAY",
      id: b.id,
      title: b.prompt,
      groupName: b.groupName,
      date: b.createdAt.toISOString(),
      published: b.publishedAt !== null,
      ...counts(waiting, ready.length - waiting.length, Math.max(0, students - ready.length)),
    };
  });
}

/** Ilovadan ustozga yuborilgan esselar: to'lovi tasdiqlangan (SUBMITTED). Navbat tartibi: «Esselar» sahifasidagi kabi updatedAt */
async function sent(prisma: PrismaService): Promise<Counted> {
  const where = { mode: "TEACHER" as const, status: "SUBMITTED" as const };
  const [waiting, rows] = await Promise.all([
    prisma.essay.count({ where }),
    prisma.essay.findMany({ where, orderBy: { updatedAt: "asc" }, take: MAX_IDS, select: { id: true, updatedAt: true } }),
  ]);
  const first = rows[0];
  return {
    kind: "SENT",
    waiting,
    done: 0,
    noPages: 0,
    oldestAt: first?.updatedAt.toISOString() ?? null,
    nextId: first?.id ?? null,
    ids: rows.map((r) => r.id),
  };
}

const MOCK_WHERE = {
  question: { type: "ESSAY" as const },
  points: null,
  textAnswer: { not: null },
  attempt: { status: { in: ["SUBMITTED" as const, "EXPIRED" as const] } },
};

/** Ilovadagi sinov essesi: «attemptId:questionId» (baholash manzili), eng eskisi birinchi */
async function mock(prisma: PrismaService) {
  const [waiting, rows] = await Promise.all([
    prisma.attemptAnswer.count({ where: MOCK_WHERE }),
    prisma.attemptAnswer.findMany({
      where: MOCK_WHERE,
      orderBy: { attempt: { finishedAt: "asc" } },
      take: MAX_IDS,
      select: { attemptId: true, questionId: true },
    }),
  ]);
  return { waiting, ids: rows.map((r) => `${r.attemptId}:${r.questionId}`) };
}

/**
 * Bitta baholash navbati: sinov yozma ishi, guruh essesi va ustozga yuborilganlar. Faqat o'qiydi.
 * Manba navbatda turadi: kutayotgani bor yoki (e'lon qilinmagan va varag'i yuklanmaganlari bor)
 */
export async function gradingQueue(prisma: PrismaService): Promise<GradingQueue> {
  const [t, g, s, m, totalEssays] = await Promise.all([
    tests(prisma),
    groupEssays(prisma),
    sent(prisma),
    mock(prisma),
    prisma.essay.count({ where: { status: { not: "DRAFT" } } }),
  ]);
  const counted = [...t, ...g, s]
    .filter((x) => x.waiting > 0 || (x.kind !== "SENT" && !x.published && x.noPages > 0))
    // Kutayotgani borlar tepada, ichida eng eskisi birinchi; qolgani (faqat varaqsiz) oxirida
    .sort((a, b) => (a.oldestAt ?? "9").localeCompare(b.oldestAt ?? "9"));
  const first = counted.find((x) => x.nextId);
  const sources: GradingSource[] = m.waiting > 0 ? [...counted, { kind: "MOCK", ...m }] : counted;
  return {
    waiting: sources.reduce((n, x) => n + x.waiting, 0),
    oldestAt: first?.oldestAt ?? null,
    next: first?.nextId ? { kind: first.kind, sourceId: first.kind === "SENT" ? null : first.id, id: first.nextId } : null,
    sources,
    totalEssays,
  };
}

/** Faqat son (bosh sahifa uchun): varaqsizlar hisobga kirmaydi */
export async function gradingWaiting(prisma: PrismaService): Promise<number> {
  const [test, group, s, m] = await Promise.all([
    prisma.externalResult.count({ where: { testScore: { not: null }, essayScore: null, essay: { imageUrls: { isEmpty: false } } } }),
    prisma.essay.count({ where: { batchId: { not: null }, reviews: { none: TEACHER }, OR: [{ imageUrls: { isEmpty: false } }, { text: { not: null } }] } }),
    prisma.essay.count({ where: { mode: "TEACHER", status: "SUBMITTED" } }),
    prisma.attemptAnswer.count({ where: MOCK_WHERE }),
  ]);
  return test + group + s + m;
}
