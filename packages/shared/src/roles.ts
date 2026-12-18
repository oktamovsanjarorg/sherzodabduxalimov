export const ROLES = ["STUDENT", "PARENT", "ASSISTANT", "TEACHER"] as const;
export type RoleName = (typeof ROLES)[number];

/** Admin paneliga kira oladigan rollar */
export const STAFF_ROLES: readonly RoleName[] = ["ASSISTANT", "TEACHER"];

export const ROLE_LABELS: Record<RoleName, string> = {
  STUDENT: "Oʻquvchi",
  PARENT: "Ota-ona",
  ASSISTANT: "Yordamchi",
  TEACHER: "Ustoz",
};

/**
 * Yordamchiga beriladigan ruxsatlar (admin panel bo'limlari).
 * Ustoz (ega) hammasiga ega. Xodimlar, zaxira va Excel eksport — faqat egada, ruxsat bilan berilmaydi.
 * Tartib va nomlar Prisma'dagi `Permission` enum bilan bir xil bo'lishi shart.
 */
export const PERMISSIONS = [
  "CONTENT",
  "ESSAYS",
  "EXTERNAL",
  "STUDENTS",
  "PARENTS",
  "GROUPS",
  "STATS",
  "STUDENT_ACCESS",
  "PAYMENTS",
  "BILLING",
  "ANNOUNCE",
  "TRASH",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

export const PERMISSION_INFO: Record<Permission, { label: string; hint: string; group: "work" | "money" }> = {
  CONTENT: { label: "Kontent", hint: "Darslar, testlar, savollar banki, videolar", group: "work" },
  ESSAYS: { label: "Esselar", hint: "Esselarni baholash, ovozli izoh, oltin toʻplam", group: "work" },
  EXTERNAL: { label: "Offline testlar", hint: "Qogʻoz test natijalarini yuklash va xabar yuborish", group: "work" },
  STUDENTS: { label: "Oʻquvchilar", hint: "Kiritish, tahrirlash, yangi kelganlarni qabul qilish", group: "work" },
  PARENTS: { label: "Ota-onalar", hint: "Ota-ona soʻrovlarini tasdiqlash yoki rad etish", group: "work" },
  GROUPS: { label: "Guruhlar va davomat", hint: "Guruh tuzish, oʻquvchi qoʻshish, davomat belgilash", group: "work" },
  STATS: { label: "Statistika", hint: "Statistika va «Yordamchi» tavsiyalari", group: "work" },
  STUDENT_ACCESS: { label: "Oʻquvchi kirishi", hint: "Bloklash, bepul ochish/yopish, hisoblarni birlashtirish, botdagi oʻquvchini oʻchirish", group: "money" },
  PAYMENTS: { label: "Toʻlovlar", hint: "Cheklar, obunalar, offline toʻlovlar, qarzdorlar, daromad", group: "money" },
  BILLING: { label: "Tariflar va narxlar", hint: "Tariflar, karta raqami, esse tekshiruvi narxi", group: "money" },
  ANNOUNCE: { label: "Eʼlonlar", hint: "Oʻquvchi va ota-onalarga xabar yuborish", group: "money" },
  TRASH: { label: "Korzinka", hint: "Oʻchirilganlarni tiklash yoki butunlay oʻchirish", group: "money" },
};

/** Yangi yordamchiga odatiy ruxsatlar: pulsiz kundalik ish (avvalgi «yordamchi» huquqlari) */
export const DEFAULT_ASSISTANT_PERMISSIONS: readonly Permission[] = ["CONTENT", "ESSAYS", "EXTERNAL", "STUDENTS", "PARENTS", "GROUPS", "STATS"];

/** Ustozda hamma ruxsat, yordamchida faqat berilgani, boshqalarda hech biri */
export function effectivePermissions(role: RoleName, permissions: readonly string[] | null | undefined): Permission[] {
  if (role === "TEACHER") return [...PERMISSIONS];
  if (role !== "ASSISTANT") return [];
  return PERMISSIONS.filter((p) => permissions?.includes(p));
}

export function hasPermission(user: { role: RoleName; permissions?: readonly string[] | null }, p: Permission): boolean {
  return effectivePermissions(user.role, user.permissions).includes(p);
}

/** Xodim Mini App'ni kim ko'zi bilan ko'radi. Rol o'zgarmaydi: admin huquqlari saqlanadi, faqat ekran almashadi */
export const STAFF_VIEWS = ["admin", "student", "parent"] as const;
export type StaffView = (typeof STAFF_VIEWS)[number];
export const STAFF_VIEW_LABELS: Record<StaffView, string> = { admin: "Admin", student: "Oʻquvchi", parent: "Ota-ona" };

/** Ota-ona panelini istalgan o'quvchi bo'yicha ko'rish: panelda to'lovlar ham bor, shuning uchun ikkala ruxsat kerak */
export const canPreviewParents = (user: { role: RoleName; permissions?: readonly string[] | null }) =>
  hasPermission(user, "PARENTS") && hasPermission(user, "PAYMENTS");
