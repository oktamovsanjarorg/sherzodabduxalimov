import { z } from "zod";
import { PERMISSIONS, ROLES } from "./roles";

/** admin: xodim bo'lsa javobga admin panel havolasi ham qo'shilsin (alohida so'rovsiz, tezroq) */
export const authTelegramBody = z.object({ initData: z.string().min(1), admin: z.boolean().optional() });
export type AuthTelegramBody = z.infer<typeof authTelegramBody>;

export const meSchema = z.object({
  id: z.string(),
  firstName: z.string(),
  lastName: z.string().nullable(),
  username: z.string().nullable(),
  photoUrl: z.string().nullable(),
  role: z.enum(ROLES),
  /** Admin panel ruxsatlari: ustozda hammasi, yordamchida berilgani */
  permissions: z.array(z.enum(PERMISSIONS)).default([]),
  /** Telegram orqali tasdiqlangan telefon (request_contact) */
  phone: z.string().nullable(),
  /** O'quvchi uchun: ota-ona ulanganmi */
  parentStatus: z.enum(["NONE", "PENDING", "APPROVED"]),
  subscription: z.object({ planName: z.string(), endsAt: z.string() }).nullable(),
  /** Offline guruh a'zosi: obunasiz hamma narsa ochiq */
  offlineGroup: z.object({ name: z.string() }).nullable().default(null),
  /** Ustoz belgilagan kirish rejimi (o'quvchi uchun) */
  accessMode: z.enum(["AUTO", "FREE", "CLOSED"]).default("AUTO"),
  /** Cheklangan rejim: ustoz va ota-ona tasdig'i hamda to'lovgacha har bo'limdan bir martadan */
  trial: z
    .object({
      limited: z.boolean(),
      /** Ustoz o'quvchini tasdiqlaganmi */
      accepted: z.boolean(),
      /** Faol obuna yoki shu oy uchun belgilangan offline to'lov bor */
      paid: z.boolean(),
      used: z.array(z.enum(["LESSON", "TOPIC_TEST", "MOCK", "ESSAY"])),
    })
    .default({ limited: false, accepted: true, paid: true, used: [] }),
  /** Ota-ona havolasi orqali kelgan, raqamini hali ulashmagan */
  pendingParentInvite: z.boolean().default(false),
  /** Shu havolani yuborgan o'quvchining ism-familiyasi: "Farzandingizni kuzatasizmi?" ekrani uchun; taklif bo'lmasa null */
  parentInviteFrom: z.string().nullable().default(null),
  /** Hisob telefon raqami orqali ustoz ro'yxatidagi o'quvchiga birlashgan, o'quvchi hali tasdiqlamagan: ilova "Bu sizmisiz?" deb so'raydi */
  claimCheck: z.boolean().default(false),
  /** O'quvchi haqiqiy ism-familiyasini hali yozmagan: hozir Telegram'dagi ism turibdi */
  needsName: z.boolean().default(false),
});
export type Me = z.infer<typeof meSchema>;

export interface AuthResponse {
  token: string;
  expiresIn: string;
  user: Me;
  /** Xodim uchun bir martalik admin panel havolasi (so'ralgan bo'lsa) */
  adminUrl?: string;
}

/** Ega «Ko'rish rejimi»da ochishi mumkin bo'lgan foydalanuvchi (o'quvchi yoki ota-ona) */
export interface ViewAsHit {
  id: string;
  name: string;
  role: "STUDENT" | "PARENT";
  groupName: string | null;
  username: string | null;
}

/** «Ko'rish rejimi» tokeni: qisqa muddatli, faqat o'qish */
export interface ViewAsResponse {
  token: string;
  /** Soniyada */
  expiresInSec: number;
  user: Me;
}

/** Ko'rish rejimi tokeni necha daqiqa amal qiladi (talab: <= 30) */
export const VIEW_AS_TTL_MIN = 25;
