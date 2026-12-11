import { Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma } from "@onatili/db";
import { type ContactRelation, normUzPhone, type StudentContactInput, type StudentInfo, type StudentInfoInput } from "@onatili/shared";
import { PrismaService } from "../prisma/prisma.service";

/** Kartada qo'shimcha ma'lumotni o'qish uchun (StudentsService.detail) */
export const contactsInclude = { orderBy: { order: "asc" } } satisfies Prisma.StudentProfile$contactsArgs;

export const contactRows = (list: StudentContactInput[]) =>
  list.map((c, order) => ({ relation: c.relation, name: c.name, phone: normUzPhone(c.phone) ?? c.phone, order }));

type InfoRow = {
  birthDate: Date | null;
  school: string | null;
  address: string | null;
  note: string | null;
  contacts: { relation: string; name: string | null; phone: string }[];
};

export function infoView(s: InfoRow): StudentInfo {
  return {
    birthDate: s.birthDate?.toISOString().slice(0, 10) ?? null,
    school: s.school,
    address: s.address,
    note: s.note,
    contacts: s.contacts.map((c) => ({ relation: c.relation as ContactRelation, name: c.name, phone: c.phone })),
  };
}

/** O'quvchi haqida ustoz kiritadigan qo'shimcha ma'lumot: tug'ilgan sana, maktab, manzil, izoh va ota-ona raqamlari */
@Injectable()
export class StudentInfoService {
  constructor(private readonly prisma: PrismaService) {}

  async save(actorId: string, studentId: string, d: StudentInfoInput) {
    const exists = await this.prisma.studentProfile.findUnique({ where: { id: studentId }, select: { id: true } });
    if (!exists) throw new NotFoundException("O'quvchi topilmadi");
    await this.prisma.studentProfile.update({
      where: { id: studentId },
      data: {
        birthDate: d.birthDate ? new Date(`${d.birthDate}T00:00:00Z`) : null,
        school: d.school,
        address: d.address,
        note: d.note,
        contacts: {
          deleteMany: {},
          create: contactRows(d.contacts),
        },
      },
    });
    // Jurnalga mazmuni yozilmaydi (shaxsiy ma'lumot), faqat nima to'ldirilgani
    const filled = (["birthDate", "school", "address", "note"] as const).filter((k) => d[k]);
    await this.prisma.auditLog.create({
      data: { actorId, action: "student.info", entity: "StudentProfile", entityId: studentId, meta: { filled, contacts: d.contacts.length } },
    });
  }
}
