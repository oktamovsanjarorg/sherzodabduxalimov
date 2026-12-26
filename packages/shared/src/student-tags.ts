/** Oʻquvchi belgilari: eʼlonda «Faqat shular», Xabarlarda filtr. Bir nechtasi tanlansa, biri mos kelgani yetadi */
export const STUDENT_TAGS = ["DEBTOR", "NO_PARENT", "NEW", "NOT_ON_BOT"] as const;
export type StudentTag = (typeof STUDENT_TAGS)[number];

export const STUDENT_TAG_LABELS: Record<StudentTag, string> = {
  /** Toʻlovlar sahifasidagi «Qarzdor» bilan bir xil: vaʼda berganlar kirmaydi */
  DEBTOR: "Qarzdorlar",
  NO_PARENT: "Ota-onasi yoʻq",
  /** Botdan oʻzi kirgan, ustoz hali koʻrib chiqmagan */
  NEW: "Yangi kelgan",
  NOT_ON_BOT: "Botga kirmagan",
};

export const isStudentTag = (x: unknown): x is StudentTag => (STUDENT_TAGS as readonly unknown[]).includes(x);
