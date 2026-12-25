import type { Me } from "./api-types";
import type { CourseView, LessonSummary, TestSummary } from "./content-types";

// Oʻquvchi ilovasidagi "Mashq" (Darslar | Testlar): qaysi dars yoki sinov tepada turadi va nega yopiq.
// Ruxsatni server hal qiladi (AccessService); bu yerda uning javobi faqat oʻquvchiga tushuntiriladi.

type Who = Pick<Me, "accessMode" | "trial" | "parentStatus">;

/** subscription: obuna yoki guruh yoʻq; closed: ustoz kirishni yopgan; trial: sinov rejimidagi bitta imkoniyat ishlatilgan */
export type LockReason = "subscription" | "closed" | "trial";
export type PracticeItem = "dars" | "test" | "sinov";

const paidLock = (me: Who): LockReason => (me.accessMode === "CLOSED" ? "closed" : "subscription");
const trialSpent = (me: Who, kind: Me["trial"]["used"][number]) => me.trial.limited && me.trial.used.includes(kind);

/** Server xatosining kodi boʻyicha sabab (dars toʻgʻridan-toʻgʻri havola bilan ochilganda); boshqa xato boʻlsa null */
export function lockOfCode(me: Who, code: string | undefined): LockReason | null {
  if (code === "SUBSCRIPTION_REQUIRED") return paidLock(me);
  return code === "TRIAL_LIMIT" ? "trial" : null;
}

/** Sinov rejimida ochilgan darsning oʻzi qayta ochilaveradi */
export function lessonLock(me: Who, l: LessonSummary): LockReason | null {
  if (l.locked) return paidLock(me);
  return trialSpent(me, "LESSON") && !l.openedAt ? "trial" : null;
}

/** Boshlangan test sinov rejimida ham oxirigacha ishlanadi */
export function testLock(me: Who, t: TestSummary): LockReason | null {
  if (t.locked) return paidLock(me);
  return trialSpent(me, t.type === "MOCK" ? "MOCK" : "TOPIC_TEST") && !t.inProgressAttemptId ? "trial" : null;
}

export interface LockInfo {
  title: string;
  /** Nega yopiq va nima qilish kerak */
  text: string;
  action: { label: string; to: "subscribe" | "chat" | "parents" };
}

const WRITE = { label: "Ustozga yozish", to: "chat" } as const;

function trialMissing(me: Who): string[] {
  return [
    me.parentStatus === "NONE" ? "ota-onangizni ulash" : me.parentStatus === "PENDING" ? "ota-onangizni ustoz tasdiqlashi" : null,
    me.trial.accepted ? null : "sizni ustoz tasdiqlashi",
    me.trial.paid ? null : "toʻlov",
  ].filter((x) => x !== null);
}

export function lockInfo(me: Who, reason: LockReason, item: PracticeItem): LockInfo {
  const title = `Bu ${item} hozir yopiq`;
  if (reason === "closed") return { title, text: "Ustoz kirishingizni vaqtincha yopgan. Ochtirish uchun ustozga yozing.", action: WRITE };
  if (reason === "subscription")
    return {
      title,
      text: "Obunasi bor yoki guruhda oʻqiydigan oʻquvchilarga ochiq. Obunani toʻlab, chekni yuboring: ustoz tasdiqlagach ochiladi.",
      action: { label: "Obuna boʻlish", to: "subscribe" },
    };
  const missing = trialMissing(me);
  return {
    title,
    text: `Sinov rejimida bitta ${item} ochiladi, siz undan foydalangansiz.${missing.length ? ` Hammasi ochilishi uchun kerak: ${missing.join(", ")}.` : ""}`,
    // Avval oʻquvchining oʻzi qila oladigan ish
    action: me.parentStatus === "NONE" ? { label: "Ota-onani ulash", to: "parents" } : me.trial.paid ? WRITE : { label: "Toʻlovga oʻtish", to: "subscribe" },
  };
}

export const hasLessons = (courses: readonly CourseView[]) => courses.some((c) => c.topics.some((t) => t.lessons.length > 0));
export const hasTests = (courses: readonly CourseView[], mocks: readonly TestSummary[]) =>
  mocks.length > 0 || courses.some((c) => c.topics.some((t) => t.tests.length > 0));

export interface LessonPick {
  /** resume: ochilgan, tugatilmagan; first: hali birorta dars koʻrilmagan; next: keyingisi; locked: qolganlari yopiq */
  kind: "resume" | "first" | "next" | "locked";
  lesson: LessonSummary;
}

const openedMs = (l: LessonSummary) => Date.parse(l.openedAt ?? "");

/** "Darslar" tepasidagi bitta dars. Hammasi koʻrilgan (yoki dars yoʻq) boʻlsa null */
export function pickLesson(me: Who, courses: readonly CourseView[]): LessonPick | null {
  const all = courses.flatMap((c) => c.topics.flatMap((t) => t.lessons));
  const left = all.filter((l) => !l.completed);
  const open = left.filter((l) => !lessonLock(me, l));
  const [resume] = open.filter((l) => l.openedAt).sort((a, b) => openedMs(b) - openedMs(a));
  if (resume) return { kind: "resume", lesson: resume };
  if (open[0]) return { kind: left.length === all.length ? "first" : "next", lesson: open[0] };
  return left[0] ? { kind: "locked", lesson: left[0] } : null;
}

/** "Testlar" tepasidagi milliy sinov: boshlangani, keyin ishlanmagani, keyin ishlangani, oxirida yopigʻi. Qoralama (xodim) eng oxirida */
export function pickMock(me: Who, mocks: readonly TestSummary[]): TestSummary | null {
  const rank = (t: TestSummary) => (t.isDraft ? 4 : testLock(me, t) ? 3 : t.inProgressAttemptId ? 0 : t.bestPercent === null ? 1 : 2);
  return [...mocks].sort((a, b) => rank(a) - rank(b))[0] ?? null;
}

export interface TopicTest {
  test: TestSummary;
  topicTitle: string;
  /** Mavzuda bittagina test: nomi oʻrniga "Mavzu testi" yoki mavzu nomi yetadi */
  only: boolean;
}

/** Mavzu testlari ikkiga: oddiy va matn ustidagi. Har test bittasida chiqadi */
export function splitTopicTests(courses: readonly CourseView[]): { topic: TopicTest[]; passage: TopicTest[] } {
  const all = courses.flatMap((c) =>
    c.topics.flatMap((t) => {
      const plain = t.tests.filter((x) => !x.withPassage).length;
      return t.tests.map((test) => ({ test, topicTitle: t.title, only: plain === 1 }));
    }),
  );
  return { topic: all.filter((x) => !x.test.withPassage), passage: all.filter((x) => x.test.withPassage) };
}
