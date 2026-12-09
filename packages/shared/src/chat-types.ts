import { z } from "zod";

/** Telegram orqali kelgan media turi */
export const CHAT_MEDIA_KINDS = ["photo", "voice", "video", "document", "audio"] as const;
export type ChatMediaKind = (typeof CHAT_MEDIA_KINDS)[number];

export const CHAT_MEDIA_LABELS: Record<ChatMediaKind, string> = {
  photo: "📷 Rasm",
  voice: "🎤 Ovozli xabar",
  video: "🎬 Video",
  document: "📎 Fayl",
  audio: "🎵 Audio",
};

export interface ChatMessageView {
  id: string;
  direction: "IN" | "OUT";
  text: string | null;
  mediaKind: ChatMediaKind | null;
  /** OUT: javob yozgan xodim («Ustoz» yoki ismi — admin panelda) */
  authorName: string | null;
  /** system: botning o'zi yuborgan xabar (davomat, natija, e'lon, salomlashuv) yoki odamning bot amali (/start, raqam) */
  /** event: o'quvchining ilovadagi ishi (esse, test, dars, to'lov) — bazadagi tarixdan, Telegram «xizmat xabari» kabi */
  via: "bot" | "app" | "admin" | "system" | "event";
  /** Muammo: yetkazilmadi, botni bloklagan, AI xatosi, bot «hozir bo'lmadi» degan */
  problem: boolean;
  createdAt: string;
}

/** Admin: suhbatlar ro'yxatining bir qatori */
export interface ChatThreadRow {
  userId: string;
  name: string;
  role: "PARENT" | "STUDENT";
  /** Ota-ona: farzandlari; o'quvchi: guruhi */
  about: string | null;
  lastText: string;
  lastAt: string;
  lastDirection: "IN" | "OUT";
  /** Javob kutayotgan xabarlar soni */
  waiting: number;
  /** Oxirgi 7 kunda muammo bo'lgan */
  problem: boolean;
}

export type ChatListFilter = "all" | "waiting" | "problems";

/** Admin: «Yangi xabar» — istalgan odamni topish */
export interface ChatPerson {
  userId: string;
  name: string;
  role: "PARENT" | "STUDENT";
  about: string | null;
  username: string | null;
}

export interface ChatThread {
  user: {
    id: string;
    name: string;
    role: "PARENT" | "STUDENT";
    username: string | null;
    phone: string | null;
    /** Bot orqali yozish mumkinmi (Telegram hisobi bor) */
    reachable: boolean;
    /** Ota-ona: farzandlari; o'quvchi: o'zi. studentId — admin paneldagi o'quvchi sahifasi */
    students: { studentId: string; name: string; groupName: string | null }[];
  };
  messages: ChatMessageView[];
}

/** Mini App va admin paneldan yuboriladigan matn */
export const chatSendBody = z.object({ text: z.string().trim().min(1, "Xabar bo'sh").max(3000, "Xabar juda uzun (3000 belgigacha)") });
