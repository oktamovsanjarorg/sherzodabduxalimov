/** Panel "Bugun": bugungi bitta dars (jadval bo'yicha) */
export interface AdminTodayLesson {
  groupId: string;
  name: string;
  schedule: string | null;
  /** Dars boshlanishi: kun boshidan daqiqa (Toshkent); jadvalda vaqt yo'q bo'lsa null */
  startMin: number | null;
  students: number;
  /** Bugun davomati belgilanganlar va ulardan kelganlari */
  marked: number;
  present: number;
  /** DONE: davomat olindi; NOW: dars vaqti keldi, davomat olinmagan; LATER: hali boshlanmagan */
  state: "DONE" | "NOW" | "LATER";
}

/**
 * Panel bosh sahifasi (GET /admin/today): kutayotgan ishlar son bilan va bugungi darslar.
 * todo ichida null: xodimda shu ishga ruxsat yo'q (0 emas: ko'rsatilmaydi)
 */
export interface AdminToday {
  /** Toshkent bo'yicha bugun (YYYY-MM-DD) */
  date: string;
  todo: {
    /** Oylik to'lovi kechikkan (muhlat ham o'tgan) guruh o'quvchilari; maxDays: eng uzog'i necha kun */
    overduePayments: { count: number; maxDays: number } | null;
    /** Tasdiq kutayotgan cheklar */
    receipts: number | null;
    /** Yangi kirgan, ko'rib chiqilmagan o'quvchilar */
    newStudents: number | null;
    /** Tasdiq kutayotgan ota-ona so'rovlari */
    parentRequests: number | null;
    /** Javob kutayotgan suhbatlar */
    waitingMessages: number | null;
    /** Baholash navbati: GET /admin/grading-queue dagi waiting */
    grading: number | null;
  };
  /** Bugungi darslar, vaqt tartibida */
  lessons: AdminTodayLesson[];
  /** Hali davomati olinmagan birinchi dars (lessons ichidagi groupId) */
  nextLessonGroupId: string | null;
  /** Oxirgi 7 kunda davomati olinmay qolgan dars kunlari */
  missed: { groupId: string; name: string; date: string }[];
  /** Shu xodim baholagan esselar (har uch manbadan): bugun va shu hafta (dushanbadan) */
  mine: { gradedToday: number; gradedWeek: number };
}

interface GradingCounts {
  /** Baholashga tayyor (varag'i yoki matni bor), ustoz hali baholamagan */
  waiting: number;
  /** Ustoz baholagan */
  done: number;
  /** Varag'i hali yuklanmagan */
  noPages: number;
  /** Eng eski kutayotgan ish qachondan beri (ISO) */
  oldestAt: string | null;
  /** Navbatdagi (eng eski) ish: TEST'da natija id, qolganida esse id */
  nextId: string | null;
}

/**
 * Baholash navbatidagi bitta manba. Esse uch joyda yashaydi, navbat bitta:
 * TEST — qog'oz sinovning yozma ishi; GROUP_ESSAY — guruh essesi; SENT — ilovadan ustozga yuborilgan (to'lovi tasdiqlangan);
 * MOCK — ilovadagi sinov essesi
 */
export type GradingSource =
  | ({ kind: "TEST"; id: string; title: string; date: string | null; published: boolean } & GradingCounts)
  | ({ kind: "GROUP_ESSAY"; id: string; title: string; groupName: string; date: string; published: boolean } & GradingCounts)
  | ({ kind: "SENT" } & GradingCounts)
  | { kind: "MOCK"; waiting: number };

export interface GradingQueue {
  /** Hamma manbadagi kutayotgan esselar */
  waiting: number;
  oldestAt: string | null;
  /** "Navbatdan boshlash": eng eskisi */
  next: { kind: "TEST" | "GROUP_ESSAY" | "SENT"; sourceId: string | null; id: string } | null;
  /** Kutayotgani bor manbalar; ichida eng eskisi birinchi */
  sources: GradingSource[];
  /** Barcha erkin esselar soni ("Barcha esselar" havolasi uchun) */
  totalEssays: number;
}
