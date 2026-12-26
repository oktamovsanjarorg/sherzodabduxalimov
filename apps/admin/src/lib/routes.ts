/**
 * Panel manzillari (redesign, R-08). Tablar: Bugun, Davomat, Baholash, Toʻlov, Oʻquvchilar; qolgani yon menyu va «Yana»da.
 * Manzilni qoʻlda yozmang: shu yerdan oling, shunda eski va yangi manzil bir joyda koʻrinadi.
 */
export const R = {
  today: "/",
  attendance: "/davomat",
  /** Baholash: bitta navbat (R-10) */
  grading: "/baholash",
  /** Bitta ishni baholash: tur (essay | test | mock) va id; `skip` — oʻtkazib yuborilganlar */
  gradePattern: "/baholash/ish/:kind/:id",
  grade: (kind: string, id: string) => `/baholash/ish/${kind}/${encodeURIComponent(id)}`,
  /** Qogʻoz sinov yozma ishlari (varaq yuklash, AIʼga yuborish) va guruh esselari (kamera) */
  gradingTests: "/baholash/sinov",
  gradingGroups: "/baholash/guruh",
  payments: "/tolovlar",
  /** Guruhlar boʻlimi: holati, guruhi va oyi tanlangan holda (Statistikadagi qatorlar shuni ochadi) */
  paymentsOf: (p: { filter?: string; group?: string; month?: string }) => `/tolovlar?${new URLSearchParams(p).toString()}`,
  students: "/oquvchilar",
  /** Roʻyxatdagi tanlov: guruh id'si, online, none, parents, bot */
  studentsOf: (view: string) => `/oquvchilar?group=${encodeURIComponent(view)}`,
  /** Yangi kirganlar va ota-ona soʻrovlari; `?tab=` boʻlimi */
  review: "/oquvchilar/korib-chiqish",
  reviewTab: (tab: "new" | "parents" | "old" | "archive" | "dups") => `/oquvchilar/korib-chiqish${tab === "new" ? "" : `?tab=${tab}`}`,
  student: (id: string) => `/oquvchilar/${id}`,
  parents: "/ota-onalar",
  messages: "/xabarlar",
  chat: (userId: string) => `/xabarlar/${userId}`,
  /** Qogʻoz sinovlar (menyuda «Testlar») */
  tests: "/sinovlar",
  test: (id: string) => `/sinovlar/${id}`,
  stats: "/statistika",
  advisor: "/maslahat",
  finance: "/hisob-kitob",
  announcements: "/elonlar",
  announcementNew: "/elonlar/yangi",
  announcement: (id: string) => `/elonlar/${id}`,
  announcementEdit: (id: string) => `/elonlar/${id}/tahrir`,
  /** Darslar va testlar (kontent): darslar, ilovadagi testlar, savollar banki */
  content: "/kontent",
  lesson: (id: string) => `/kontent/darslar/${id}`,
  contentTests: "/kontent/testlar",
  contentTest: (id: string) => `/kontent/testlar/${id}`,
  questions: "/kontent/savollar",
  /** Telefonda ☰: kam ishlatiladiganlar. Kompyuterda «Sozlamalar» */
  more: "/yana",
  staff: "/xodimlar",
  billing: "/narxlar",
  trash: "/ochirilganlar",
  backups: "/zaxira",
  /** Ega: oʻquvchi yoki ota-onani qidirib, ilovani ular koʻrgandek ochadi */
  viewAs: "/korish-rejimi",
} as const;

/**
 * Eski manzil -> yangisi. Xatchoʻplar, botdagi eski xabarlar va ochiq qolgan eski panel shu manzillar bilan keladi:
 * soʻrov qatori (`?tab=`, `?group=`) va `#` qismi saqlanadi.
 */
export const LEGACY: readonly (readonly [from: string, to: string])[] = [
  ["attendance", R.attendance],
  ["essays", R.grading],
  ["payments", R.payments],
  ["students", R.students],
  ["students/:id", R.student(":id")],
  ["parents", R.parents],
  ["messages", R.messages],
  ["messages/:userId", R.chat(":userId")],
  ["external", R.tests],
  ["external/:id", R.test(":id")],
  ["stats", R.stats],
  ["advisor", R.advisor],
  ["finance", R.finance],
  ["announcements", R.announcements],
  ["announcements/new", R.announcementNew],
  ["announcements/:id", R.announcement(":id")],
  ["announcements/:id/edit", R.announcementEdit(":id")],
  ["content", R.content],
  ["lessons/:id", R.lesson(":id")],
  ["tests", R.contentTests],
  ["tests/:id", R.contentTest(":id")],
  ["questions", R.questions],
  ["more", R.more],
  ["staff", R.staff],
  ["billing", R.billing],
  ["trash", R.trash],
  ["backups", R.backups],
  ["view-as", R.viewAs],
];
