import { Injectable } from "@nestjs/common";
import type { Prisma } from "@onatili/db";
import type { StudentViewCounts } from "@onatili/shared";
import { PrismaService } from "../prisma/prisma.service";
import { listedWhere, stateWhere } from "./student-state";

/**
 * O'quvchilar ro'yxatidagi tanlov (groupId so'rov qatori): guruh id'si, "all", "online", "none", "bot".
 * Bo'sh: hamma o'quvchi, ko'rib chiqilmagani ham (qidiruv va sinov ismlarini bog'lash)
 */
export function viewFilter(view: string | undefined): Prisma.StudentProfileWhereInput {
  switch (view) {
    case undefined:
    case "":
      return {};
    case "all":
      return listedWhere;
    case "online":
      return stateWhere.ONLINE;
    case "none":
      return stateWhere.NO_GROUP;
    case "bot":
      return { user: { telegramId: { not: null } } };
    default:
      return { groupId: view };
  }
}

/** «Kimlar ko'rinsin?» oynasidagi sonlar: ro'yxatning o'zi bilan bir xil filtrdan */
@Injectable()
export class StudentViewsService {
  constructor(private readonly prisma: PrismaService) {}

  async counts(): Promise<StudentViewCounts> {
    const count = (where: Prisma.StudentProfileWhereInput) => this.prisma.studentProfile.count({ where: { AND: [where, { user: { role: "STUDENT" } }] } });
    const [groups, byGroup, all, online, none, botStudents, parents] = await Promise.all([
      this.prisma.group.findMany({ orderBy: [{ isActive: "desc" }, { name: "asc" }], select: { id: true, name: true, isActive: true } }),
      this.prisma.studentProfile.groupBy({ by: ["groupId"], where: { groupId: { not: null }, user: { role: "STUDENT" } }, _count: true }),
      count(listedWhere),
      count(stateWhere.ONLINE),
      count(stateWhere.NO_GROUP),
      count(viewFilter("bot")),
      this.prisma.user.count({ where: { role: "PARENT" } }),
    ]);
    const size = new Map(byGroup.map((g) => [g.groupId, g._count]));
    return {
      all,
      online,
      none,
      parents,
      bot: botStudents + parents,
      // Yopilgan guruh faqat ichida o'quvchi qolgan bo'lsa ko'rinadi: aks holda «Barcha» yig'indisi mos kelmasdi
      groups: groups.map((g) => ({ ...g, count: size.get(g.id) ?? 0 })).filter((g) => g.isActive || g.count > 0),
    };
  }
}
