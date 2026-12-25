import type { Prisma } from "@onatili/db";

/** Oʻquvchiga ochiladigan test: nashr qilingan; mavzu testi boʻlsa, kursi ham yashirin emas */
export const openTests = { isPublished: true, OR: [{ type: "MOCK" }, { topic: { course: { isPublished: true } } }] } satisfies Prisma.TestWhereInput;

/** Roʻyxatlarda savolsiz test chiqmaydi */
export const listedTests = { ...openTests, questions: { some: {} } } satisfies Prisma.TestWhereInput;

/** Oʻquvchiga koʻrinadigan dars */
export const listedLessons = { isPublished: true, topic: { course: { isPublished: true } } } satisfies Prisma.LessonWhereInput;
