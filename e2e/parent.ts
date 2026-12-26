import type { Page } from "@playwright/test";
import { PrismaClient } from "@onatili/db";
import { tashkentToday, type ChildDetail, type ChildEssay, type ChildView, type MyExternalResult } from "@onatili/shared";
import { newTgId, openAsTelegram, type TgUser } from "./telegram";

// R-07: ota-ona ilovasi testlari uchun umumiy yordamchilar. Ota-ona hisobi bazada yaratiladi (kirish haqiqiy);
// farzand ma'lumoti yo ham bazadan (haqiqiy API), yo testda beriladi (shakli packages/shared ChildDetail;
// API tomoni apps/api/test/child-view.e2e.test.ts da).

export const prisma = new PrismaClient();

/** Brauzer soati shu kunga qo'yiladi: «Bugun, juma» kabi yozuvlar har kuni bir xil chiqadi */
export const TODAY = "2026-12-18";
export const NOW = new Date(`${TODAY}T15:30:00+05:00`);

const ymdDate = (ymd: string) => new Date(`${ymd}T00:00:00Z`);
export const daysBefore = (ymd: string, n: number) => new Date(ymdDate(ymd).getTime() - n * 86_400_000).toISOString().slice(0, 10);

/** Ota-ona hisobi (farzandsiz): Telegram'dan kirganda darhol ota-ona ilovasi ochiladi */
export async function newParent(firstName = "Malika", lastName = "Allayarova"): Promise<TgUser> {
  const id = newTgId();
  await prisma.user.create({ data: { telegramId: BigInt(id), firstName, lastName, role: "PARENT", phone: `+99891${String(id).slice(-7)}` } });
  return { id, first_name: firstName };
}

/** Guruhdagi o'quvchi va unga ulangan ota-ona; davomat: eng yangisi birinchi, bugundan boshlab kun ora */
export async function linkChild(
  parent: TgUser,
  child: { firstName: string; lastName: string; group: string; status?: "PENDING" | "APPROVED"; grades?: (number | null)[] },
) {
  const tgId = newTgId();
  const group = await prisma.group.create({ data: { name: `E2E-parent ${child.group}` } });
  const user = await prisma.user.create({
    data: {
      telegramId: BigInt(tgId),
      firstName: child.firstName,
      lastName: child.lastName,
      role: "STUDENT",
      nameLocked: true,
      student: { create: { groupId: group.id, parentLinkCode: String(tgId) } },
    },
    select: { student: { select: { id: true } } },
  });
  const studentId = user.student?.id ?? "";
  const me = await prisma.user.findUniqueOrThrow({ where: { telegramId: BigInt(parent.id) }, select: { id: true } });
  await prisma.parentLink.create({ data: { parentId: me.id, studentId, status: child.status ?? "APPROVED", relation: "ona" } });
  const today = tashkentToday();
  await prisma.attendance.createMany({
    data: (child.grades ?? []).map((grade, i) => ({
      groupId: group.id,
      studentId,
      date: ymdDate(daysBefore(today, i * 2)),
      status: grade ? ("PRESENT" as const) : ("ABSENT" as const),
      grade,
    })),
  });
  return { studentId, groupName: group.name };
}

/** Testda berilgan farzandlar: ro'yxat va har birining to'liq javobi. Kirish haqiqiy (ota-ona hisobi bazada) */
export async function openAsParent(page: Page, children: ChildDetail[], opts: { path?: string; status?: ChildView["status"] } = {}) {
  const parent = await newParent();
  const list: ChildView[] = children.map((c) => ({ id: c.id, name: c.name, status: opts.status ?? "APPROVED", groupName: c.groupName, online: c.online }));
  await page.clock.setFixedTime(NOW);
  await page.route("**/api/me/children", (route) => route.fulfill({ json: list }));
  await page.route("**/api/me/children/*", (route) => {
    const child = children.find((c) => route.request().url().endsWith(`/${c.id}`));
    return child ? route.fulfill({ json: child }) : route.fulfill({ status: 404, json: { message: "Farzand topilmadi" } });
  });
  await openAsTelegram(page, parent, opts.path);
  return parent;
}

const BAND_LABELS = [
  "Publitsistik uslub",
  "Qarashlar",
  "Dalillar",
  "Tuzilish",
  "Xatboshilar",
  "Izchillik",
  "Imlo",
  "Punktuatsiya",
  "Qoʻshimcha",
  "Soʻz",
  "Leksika",
  "Sheva",
];
export const bands = (scores: number[], comments: Record<number, string> = {}) =>
  scores.map((score, i) => ({ label: BAND_LABELS[i] ?? `Band ${i + 1}`, score, max: 2, comment: comments[i] ?? null }));

export const TEACHER_ESSAY: ChildEssay = {
  id: "essay-teacher",
  source: "teacher",
  kind: "essay",
  title: "Texnologiya inson muloqotini boyitadimi?",
  score: 21,
  max: 24,
  date: `${TODAY}T09:10:00.000Z`,
  comment: "Xulosa qismi kuchli chiqibdi.",
  bands: bands([2, 2, 1.5, 2, 2, 1.5, 1.5, 1, 2, 1.5, 2, 2], { 7: "Vergullarga eʼtibor bering." }),
  resultId: null,
};
export const aiEssay = (id: string, score: number, date: string): ChildEssay => ({
  id,
  source: "ai",
  kind: "essay",
  title: "Kitob oʻqish odat boʻlishi kerakmi?",
  score,
  max: 24,
  date: `${date}T10:00:00.000Z`,
  comment: "AI izohi",
  bands: bands([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2]),
  resultId: null,
});

const test_ = (id: string, takenAt: string, grade: string, scaledScore: number, rank: number, participants: number): MyExternalResult => ({
  id,
  title: "Milliy sinov",
  subject: "Ona tili",
  takenAt: `${takenAt}T04:00:00.000Z`,
  correct: 30,
  questionCount: 45,
  score: 30,
  maxScore: 45,
  percent: 67,
  scaledScore,
  grade,
  rank,
  participants,
  testOnly: false,
});
export const TESTS = [
  test_("test-1", "2026-12-13", "A", 61.2, 12, 216),
  test_("test-2", "2026-12-06", "B+", 52.4, 58, 244),
  test_("test-3", "2026-11-29", "B", 48, 80, 230),
];

/** 8 dars: eng yangisi birinchi. Baho 0: kelmagan kun */
export const records = (grades: number[], from = TODAY): ChildDetail["attendance"]["records"] =>
  grades.map((g, i) => ({ date: daysBefore(from, i * 2), status: g ? "PRESENT" : "ABSENT", grade: g || null, note: null }));

/** Maket ilova-14, birinchi holat: dars kuni, hammasi joyida */
export const DILNOZA: ChildDetail = {
  id: "child-dilnoza",
  name: "Dilnoza Allayarova",
  groupName: "Du-Chor-Ju 14:00",
  online: false,
  schedule: "Du-Chor-Ju 14:00",
  lesson: { when: "today", date: TODAY, tone: "good", text: "Darsga keldi, baho 5", note: null, monthText: "Dekabrda 8 ta darsdan 7 tasiga kelgan" },
  attendance: { month: { came: 7, total: 8, late: 0, absent: 1, avgGrade: 4.6 }, records: records([5, 5, 0, 4, 5, 4, 5, 4]) },
  tests: TESTS,
  pendingTests: [],
  essays: [TEACHER_ESSAY, aiEssay("essay-ai", 17.5, "2026-12-15")],
  payments: {
    offline: {
      feeUzs: 350000,
      coveredUntil: "2027-01-04",
      overdueDays: null,
      level: "none",
      history: [{ start: "2026-12-05", end: "2027-01-04", amountUzs: 350000, paidOn: "2026-12-05" }],
    },
    subscription: null,
  },
  highlights: [],
};

/** Maket ilova-14, ikkinchi holat: bugun kelmadi (shu oyda ikkinchi marta), to'lov kechikkan */
export const ABSENT: ChildDetail = {
  ...DILNOZA,
  lesson: { when: "today", date: TODAY, tone: "bad", text: "Darsga kelmadi", note: null, monthText: "Dekabrda 8 ta darsdan 6 tasiga kelgan" },
  attendance: { month: { came: 6, total: 8, late: 0, absent: 2, avgGrade: 4.5 }, records: records([0, 5, 0, 4, 5, 4, 5, 4]) },
  payments: { offline: { feeUzs: 350000, coveredUntil: "2026-12-05", overdueDays: 13, level: "overdue", history: [] }, subscription: null },
};
