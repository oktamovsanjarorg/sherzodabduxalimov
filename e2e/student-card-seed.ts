import { PrismaClient } from "@onatili/db";
import { newTgId } from "./telegram";

// student-card.spec.ts uchun maʼlumot: test tugagach oʻchiriladi.

const TAG = `E2Ekarta${Math.random().toString(36).slice(2, 8)}`;
const DAY = 86_400_000;
const prisma = new PrismaClient();
const ymd = (daysAgo: number) => new Date(`${new Date(Date.now() + 5 * 3600_000 - daysAgo * DAY).toISOString().slice(0, 10)}T00:00:00Z`);

const SECTIONS = [
  { title: "Matn bilan ishlash", fromQ: 1, toQ: 10 },
  { title: "Fonetika va imlo", fromQ: 11, toQ: 20 },
  { title: "Leksika", fromQ: 21, toQ: 30 },
  { title: "Morfologiya", fromQ: 31, toQ: 45 },
];
const marks = (...ok: number[]) => [10, 10, 10, 15].map((n, i) => "c".repeat(ok[i] ?? 0) + "w".repeat(n - (ok[i] ?? 0))).join("");
const TESTS = [
  { n: 12, ago: 3, rank: 18, correct: 23, ball: 50.7, grade: "C", answers: marks(4, 5, 5, 9) },
  { n: 11, ago: 10, rank: 21, correct: 20, ball: 48, grade: null, answers: marks(4, 4, 4, 8) },
  { n: 10, ago: 17, rank: 24, correct: 17, ball: 44.1, grade: null, answers: marks(3, 4, 4, 6) },
  { n: 9, ago: 24, rank: 3, correct: 36, ball: 64.2, grade: "B", answers: marks(8, 8, 8, 12) },
  { n: 8, ago: 31, rank: 6, correct: 33, ball: 60.5, grade: "B", answers: marks(7, 8, 7, 11) },
];

/** Sinovdagi qolgan 23 kishi: oʻrni maketdagidek chiqsin */
const others = (rank: number, percent: number) =>
  Array.from({ length: 23 }, (_, i) => {
    const p = i < rank - 1 ? percent + 5 : percent - 5;
    return { key: `name:${i}`, name: `Qatnashchi ${i}`, correct: 0, wrong: 0, blank: 45, score: 0, maxScore: 45, percent: p, answers: "" };
  });

async function seedTests(studentId: string) {
  for (const t of TESTS)
    await prisma.externalTest.create({
      data: {
        source: "CSV",
        code: `${TAG}_${t.n}`,
        title: `Milliy sinov ${t.n}`,
        questionCount: 45,
        takenAt: new Date(Date.now() - t.ago * DAY),
        sections: SECTIONS,
        results: {
          create: [
            ...others(t.rank, (t.correct / 45) * 100),
            {
              key: "name:a",
              name: "Sardor",
              studentId,
              correct: t.correct,
              wrong: 45 - t.correct,
              blank: 0,
              score: t.correct,
              maxScore: 45,
              percent: (t.correct / 45) * 100,
              scaledScore: t.ball,
              testScore: t.ball,
              grade: t.grade,
              answers: t.answers,
            },
          ],
        },
      },
    });
}

/** Toʻliq kartali oʻquvchi (qarz, ota, davomat, 5 sinov, esse) va kecha qoʻshilgan boʻsh oʻquvchi */
export async function seedCard() {
  const group = await prisma.group.create({ data: { name: "Du-Chor-Ju 9:00", schedule: "Du-Chor-Ju 9:00", monthlyFeeUzs: 350_000 } });
  const userIds: string[] = [];
  const user = async (firstName: string, lastName: string, extra: object) => {
    const u = await prisma.user.create({
      data: {
        telegramId: BigInt(newTgId()),
        firstName,
        lastName,
        role: "STUDENT",
        student: { create: { groupId: group.id, mode: "OFFLINE", parentLinkCode: `${TAG}${firstName}`, startedOn: ymd(100), ...extra } },
      },
      include: { student: true },
    });
    userIds.push(u.id);
    return u;
  };
  const u = await user("Sardor", "Rahimov", { school: "13-maktab, 11-sinf" });
  const full = u.student?.id ?? "";
  await prisma.user.update({ where: { id: u.id }, data: { phone: "+998900001003", lastAppAt: new Date() } });
  const parent = await prisma.user.create({ data: { telegramId: BigInt(newTgId()), firstName: "Rahim", lastName: "Rahimov", role: "PARENT" } });
  userIds.push(parent.id);
  await prisma.parentLink.create({ data: { parentId: parent.id, studentId: full, status: "APPROVED", relation: "ota", phone: "+998900002003" } });
  await prisma.attendance.createMany({
    data: Array.from({ length: 14 }, (_, i) => ({
      groupId: group.id,
      studentId: full,
      date: ymd(i * 2 + 1),
      status: i === 3 ? ("ABSENT" as const) : ("PRESENT" as const),
    })),
  });
  await prisma.offlinePayment.create({
    data: { studentId: full, month: ymd(45).toISOString().slice(0, 7), amountUzs: 350_000, periodStart: ymd(45), periodEnd: ymd(15) },
  });
  await prisma.essay.create({ data: { userId: u.id, mode: "TEACHER", status: "SUBMITTED", prompt: "Vatan ostonadan boshlanadi", text: "Vatan. ".repeat(30) } });
  await seedTests(full);
  const empty = (await user("Abdurahmonova", "Shaxrizoda Ergashevna", { startedOn: ymd(1) })).student?.id ?? "";
  return { full, empty, userIds, groupId: group.id };
}

export async function dropCard({ userIds, groupId }: { userIds: string[]; groupId: string }) {
  await prisma.externalTest.deleteMany({ where: { code: { startsWith: TAG } } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  await prisma.group.deleteMany({ where: { id: groupId } });
  await prisma.$disconnect();
}
