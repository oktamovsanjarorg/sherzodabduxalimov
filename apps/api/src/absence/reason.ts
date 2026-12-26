import type { Prisma } from "@onatili/db";
import { absenceSource, phoneKey, type AbsenceReason, type AbsenceSourceName, type AttendanceStatusName } from "@onatili/shared";

/** Attendance'dan sababni o'qish uchun */
export const reasonSelect = { reasonKind: true, reasonText: true, reasonBy: true } satisfies Prisma.AttendanceSelect;
type ReasonRow = Prisma.AttendanceGetPayload<{ select: typeof reasonSelect }>;

/** Kelmagan kunning sababi. Kelgan deb tuzatilgan bo'lsa ko'rsatilmaydi (yozuv qoladi: ustoz qaytarsa, qayta so'ralmaydi) */
export function reasonOf(a: ReasonRow & { status: AttendanceStatusName }): AbsenceReason | null {
  if ((a.status !== "ABSENT" && a.status !== "EXCUSED") || !a.reasonKind || !a.reasonBy) return null;
  return { kind: a.reasonKind, text: a.reasonText, by: a.reasonBy };
}

/** Kim gapiryapti: o'quvchining o'zi yoki tasdiqlangan ota-onasi */
export const speakerSelect = {
  user: { select: { id: true } },
  contacts: { select: { relation: true, phone: true } },
  parents: { where: { status: "APPROVED" }, select: { parentId: true, relation: true, phone: true, parent: { select: { phone: true } } } },
} satisfies Prisma.StudentProfileSelect;
type SpeakerRow = Prisma.StudentProfileGetPayload<{ select: typeof speakerSelect }>;

/** Otasimi yoki onasi: o'zi aytgani, bo'lmasa ustoz kiritgan raqamlardan. null: bu odamning ularga aloqasi yo'q */
export function speakerOf(sp: SpeakerRow, userId: string): AbsenceSourceName | null {
  if (sp.user.id === userId) return "STUDENT";
  const link = sp.parents.find((p) => p.parentId === userId);
  if (!link) return null;
  if (link.relation) return absenceSource(link.relation);
  const phones = [link.phone, link.parent.phone].map(phoneKey).filter(Boolean);
  return absenceSource(sp.contacts.find((c) => phones.includes(phoneKey(c.phone)))?.relation);
}
