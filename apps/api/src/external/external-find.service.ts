import { Injectable } from "@nestjs/common";
import { matchesSearch, searchNorm, type ExternalFindRow } from "@onatili/shared";
import { fullName } from "../advisor/facts";
import { PrismaService } from "../prisma/prisma.service";

/** Barcha offline testlardan o'quvchini topish: «bu o'quvchi qaysi testlarda qancha oldi» */
@Injectable()
export class ExternalFindService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Ism yoki @username bo'yicha: test faylidagi ism ham, platformadagi ism ham (admin ro'yxatlaridagi qoida bilan:
   * apostrof turi va so'z tartibi farq qilmaydi). Eng yangi testdan, ko'pi bilan 50 ta
   */
  async find(q: string): Promise<ExternalFindRow[]> {
    if (searchNorm(q).replace(/\s/g, "").length < 2) return [];
    const rs = await this.prisma.externalResult.findMany({
      orderBy: [{ test: { takenAt: "desc" } }, { percent: "desc" }],
      select: {
        id: true,
        name: true,
        username: true,
        percent: true,
        scaledScore: true,
        grade: true,
        essayScore: true,
        test: { select: { id: true, title: true, takenAt: true } },
        student: { select: { id: true, user: { select: { firstName: true, lastName: true, username: true } } } },
      },
    });
    return rs
      .filter((r) => matchesSearch(q, r.name, r.username, r.student && fullName(r.student.user), r.student?.user.username))
      .slice(0, 50)
      .map((r) => ({
        testId: r.test.id,
        testTitle: r.test.title,
        takenAt: r.test.takenAt?.toISOString() ?? null,
        resultId: r.id,
        name: r.name,
        student: r.student ? { id: r.student.id, name: fullName(r.student.user) } : null,
        percent: r.percent,
        scaledScore: r.scaledScore,
        grade: r.grade,
        essayScore: r.essayScore,
      }));
  }
}
