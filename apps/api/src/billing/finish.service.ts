import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { FinishedStudent } from "@onatili/shared";
import { fullName } from "../common/full-name";
import { PrismaService } from "../prisma/prisma.service";
import { finishedWhere, notFinished } from "./finished";

/**
 * «Ketgan»: endi kelmaydi va to'lamaydi, arxivga o'tadi (o'qishni tugatganlar ham). Guruhdan chiqariladi (Guruhlar'dagi «chiqarish» bilan bir xil), shuning uchun
 * qarzdorlar, davomat va eslatmalarda qolmaydi. Davomat, natija va to'lov yozuvlariga tegilmaydi; eski guruhiga qaytarish mumkin.
 */
@Injectable()
export class StudentFinishService {
  constructor(private readonly prisma: PrismaService) {}

  async finish(actorId: string, studentId: string) {
    const s = await this.prisma.studentProfile.findUnique({ where: { id: studentId }, select: { groupId: true } });
    if (!s) throw new NotFoundException("Oʻquvchi topilmadi");
    if (!s.groupId) throw new ConflictException("Oʻquvchi hech qaysi guruhda emas");
    // Guruh shart ichida: ikki marta bosilsa yoki shu payt boshqa guruhga o'tkazilsa, eski holat ustidan yozilmaydi
    const { count } = await this.prisma.studentProfile.updateMany({
      where: { id: studentId, groupId: s.groupId },
      data: { groupId: null, mode: "ONLINE", finishedAt: new Date(), finishedGroupId: s.groupId },
    });
    if (!count) throw new ConflictException("Oʻquvchining guruhi oʻzgargan. Sahifani yangilang");
    await this.audit(actorId, "student.finish", studentId, s.groupId);
    return { ok: true };
  }

  /** Arxivdagi o'quvchini o'zi o'qigan guruhga qaytarish */
  async restore(actorId: string, studentId: string) {
    const s = await this.prisma.studentProfile.findFirst({ where: { id: studentId, ...finishedWhere }, select: { finishedGroupId: true } });
    if (!s) throw new ConflictException("Oʻquvchi arxivda emas");
    const g = s.finishedGroupId
      ? await this.prisma.group.findUnique({ where: { id: s.finishedGroupId }, select: { id: true, name: true, isActive: true } })
      : null;
    if (!g?.isActive) throw new ConflictException("Oldingi guruhi yopilgan. «Oʻquvchilar» boʻlimidan yangi guruhga qoʻshing");
    const { count } = await this.prisma.studentProfile.updateMany({
      where: { id: studentId, ...finishedWhere },
      data: { groupId: g.id, mode: "OFFLINE", ...notFinished },
    });
    if (!count) throw new ConflictException("Oʻquvchi arxivda emas");
    await this.audit(actorId, "student.unfinish", studentId, g.id);
    return { ok: true, groupName: g.name };
  }

  async list(): Promise<FinishedStudent[]> {
    const rows = await this.prisma.studentProfile.findMany({
      where: { ...finishedWhere, user: { role: "STUDENT" } },
      orderBy: { finishedAt: "desc" },
      take: 500,
      select: { id: true, finishedAt: true, finishedGroupId: true, user: { select: { firstName: true, lastName: true, username: true, phone: true } } },
    });
    const ids = [...new Set(rows.flatMap((r) => (r.finishedGroupId ? [r.finishedGroupId] : [])))];
    const groups = new Map((await this.prisma.group.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } })).map((g) => [g.id, g.name]));
    return rows.flatMap((r) =>
      r.finishedAt
        ? [
            {
              studentId: r.id,
              name: fullName(r.user),
              username: r.user.username,
              phone: r.user.phone,
              groupId: r.finishedGroupId,
              groupName: groups.get(r.finishedGroupId ?? "") ?? null,
              finishedAt: r.finishedAt.toISOString(),
            },
          ]
        : [],
    );
  }

  private audit(actorId: string, action: string, studentId: string, groupId: string) {
    return this.prisma.auditLog.create({ data: { actorId, action, entity: "StudentProfile", entityId: studentId, meta: { groupId } } });
  }
}
