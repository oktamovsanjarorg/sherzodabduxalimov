import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { VIEW_AS_TTL_MIN, type ViewAsHit, type ViewAsResponse } from "@onatili/shared";
import { fullName } from "../advisor/facts";
import type { JwtUser } from "../auth/decorators";
import { PrismaService } from "../prisma/prisma.service";
import { UsersService } from "../users/users.service";
import { userSearchWhere } from "../users/user-search";

/**
 * «Ko'rish rejimi»: ega o'quvchi yoki ota-onaning Mini App'ini aynan ular ko'rgandek ochadi.
 * Token o'sha foydalanuvchining nomidan beriladi (shu sabab ilovaning o'zi, o'sha API javoblari), lekin `imp` belgisi bor:
 * AuthGuard unda faqat o'qishga ruxsat beradi. Har ochilish AuditLog'ga yoziladi.
 */
@Injectable()
export class ViewAsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly users: UsersService,
  ) {}

  async search(q: string | undefined): Promise<ViewAsHit[]> {
    const where = userSearchWhere(q, { contacts: true });
    if (!where) return [];
    const rows = await this.prisma.user.findMany({
      where: { role: { in: ["STUDENT", "PARENT"] }, isBlocked: false, AND: [where] },
      select: { id: true, role: true, firstName: true, lastName: true, username: true, student: { select: { group: { select: { name: true } } } } },
      orderBy: { firstName: "asc" },
      take: 20,
    });
    return rows.map((r) => ({
      id: r.id,
      name: fullName(r),
      role: r.role as "STUDENT" | "PARENT",
      groupName: r.student?.group?.name ?? null,
      username: r.username,
    }));
  }

  async open(actor: JwtUser, targetId: string): Promise<ViewAsResponse> {
    // Ko'rish tokeni bilan yangi ko'rish tokeni olib bo'lmaydi (zanjir)
    if (actor.imp || actor.role !== "TEACHER") throw new ForbiddenException("Ruxsat yo'q");
    const target = await this.prisma.user.findUnique({
      where: { id: targetId },
      select: { id: true, role: true, isBlocked: true, firstName: true, lastName: true },
    });
    if (!target || (target.role !== "STUDENT" && target.role !== "PARENT")) throw new NotFoundException("Foydalanuvchi topilmadi");
    if (target.isBlocked) throw new ForbiddenException("Hisob bloklangan");
    await this.prisma.auditLog.create({
      data: {
        actorId: actor.sub,
        action: "view_as.open",
        entity: "User",
        entityId: target.id,
        meta: { targetRole: target.role, targetName: fullName(target), ttlMin: VIEW_AS_TTL_MIN },
      },
    });
    const token = await this.jwt.signAsync({ sub: target.id, role: target.role, imp: { by: actor.sub } }, { expiresIn: `${VIEW_AS_TTL_MIN}m` });
    return { token, expiresInSec: VIEW_AS_TTL_MIN * 60, user: await this.users.me(target.id) };
  }
}
