import { BadRequestException, Injectable } from "@nestjs/common";
import type { StudentReviewBulkInput } from "@onatili/shared";
import { PrismaService } from "../prisma/prisma.service";
import { StudentsService } from "./students.service";

export interface BulkResult {
  done: number;
  skipped: number;
}

/** «Ko'rib chiqish» navbatida ko'p o'quvchini bir bosishda hal qilish. Har biri alohida (bittasi xato bo'lsa, qolganlari bajariladi) */
@Injectable()
export class StudentReviewBulkService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly students: StudentsService,
  ) {}

  async run(actorId: string, input: StudentReviewBulkInput, isTeacher: boolean): Promise<BulkResult> {
    if (input.action === "reject" && !isTeacher) throw new BadRequestException("Rad etishni faqat ustoz qila oladi");
    if (input.action === "group" && !input.groupId) throw new BadRequestException("Guruhni tanlang");
    // Faqat hali ko'rib chiqilmagan o'quvchilar: allaqachon qabul qilingan odamga tegilmaydi
    const open = await this.prisma.studentProfile.findMany({
      where: { id: { in: input.ids }, acceptedAt: null, user: { role: "STUDENT", isBlocked: false } },
      select: { id: true },
    });
    let done = 0;
    for (const { id } of open) {
      try {
        if (await this.one(actorId, input, id)) done++;
      } catch {
        // masalan, guruh yopilgan: bu o'quvchi o'tkazib yuboriladi
      }
    }
    return { done, skipped: input.ids.length - done };
  }

  private async one(actorId: string, input: StudentReviewBulkInput, id: string) {
    switch (input.action) {
      case "group":
        return (await this.students.accept(actorId, id, input.groupId ?? null)).ok;
      case "none":
      case "online":
        return (await this.students.accept(actorId, id, null)).ok;
      case "archive":
        return this.students.setArchived(actorId, id, true);
      case "restore":
        return this.students.setArchived(actorId, id, false);
      case "reject":
        await this.students.setBlocked(actorId, id, true, "Rad etildi: ustoz oʻquvchisi emas");
        return true;
    }
  }
}
