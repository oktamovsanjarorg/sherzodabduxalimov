/**
 * O'quvchining holati. Qo'lda belgilanmaydi: guruhi, obunasi va ko'rib chiqilganidan hisoblanadi (Sanjar qarori, 2026-12-25).
 * «Online» va «Guruhsiz» ikki xil holat: online o'quvchi obunaga to'lagan, guruhsiz esa na guruhga, na obunaga ega.
 */
export type StudentState = "NEW" | "GROUP" | "ONLINE" | "NO_GROUP" | "FINISHED";

export interface StudentStateFacts {
  inGroup: boolean;
  /** To'lovi tasdiqlangan obunasi bo'lgan (muddati tugagan bo'lsa ham; bekor qilingani sanalmaydi) */
  subscribed: boolean;
  /** Ustoz ko'rib chiqqan yoki o'zi qo'lda kiritgan */
  reviewed: boolean;
  /** Arxivda: ketgan yoki o'qishni tugatgan */
  finished?: boolean;
}

export function studentState(s: StudentStateFacts): StudentState {
  if (s.inGroup) return "GROUP";
  if (!s.reviewed) return "NEW";
  if (s.finished) return "FINISHED";
  return s.subscribed ? "ONLINE" : "NO_GROUP";
}

/** Guruh nomi o'rnida turadigan yozuv (o'quvchi guruhda bo'lmasa) */
export const STUDENT_STATE_LABELS: Record<StudentState, string> = {
  NEW: "Koʻrib chiqilmagan",
  GROUP: "Guruhda",
  ONLINE: "Online",
  NO_GROUP: "Guruhsiz",
  FINISHED: "Arxivda",
};

/** Ro'yxat va kartadagi yozuv: guruhi bo'lsa nomi, bo'lmasa holati */
export const placeLabel = (s: { group: { name: string } | null; state: StudentState }): string => s.group?.name ?? STUDENT_STATE_LABELS[s.state];

/** «Kimlar ko'rinsin?» ro'yxati: guruh id'si yoki shu nomlardan biri */
export const STUDENT_VIEWS = ["all", "online", "none", "bot"] as const;
export type StudentView = (typeof STUDENT_VIEWS)[number];

/** GET /admin/students/views: har bir tanlovdagi haqiqiy son. all = guruhlar + online + none */
export interface StudentViewCounts {
  all: number;
  groups: { id: string; name: string; isActive: boolean; count: number }[];
  online: number;
  none: number;
  parents: number;
  /** Botga kirgan hamma: o'quvchi (ko'rib chiqilmagani ham) va ota-ona */
  bot: number;
}
