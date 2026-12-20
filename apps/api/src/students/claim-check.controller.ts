import { Body, Controller, HttpCode, Post } from "@nestjs/common";
import { z } from "zod";
import { parse } from "../admin/zod";
import { CurrentUser, type JwtUser } from "../auth/decorators";
import { fullName } from "../common/full-name";
import { esc } from "../notify/telegram";
import { PrismaService } from "../prisma/prisma.service";
import { StaffService } from "../staff/staff.service";
import { UsersService } from "../users/users.service";
import { claimPending } from "./claim-check";

/**
 * Ilovadagi "Bu sizmisiz?" ekrani (redesign, R-04): raqami ustoz ro'yxatidagi o'quvchiga mos kelib, hisobi birlashgan odam
 * buni tasdiqlaydi yoki rad etadi. Birlashtirishning o'zi o'zgarmagan (bot raqamni olganda); rad etilsa, ustozga xabar boradi:
 * noto'g'ri birlashgan hisob endi jim qolmaydi.
 */
@Controller("me")
export class ClaimCheckController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly users: UsersService,
    private readonly staff: StaffService,
  ) {}

  @Post("claim-check")
  @HttpCode(200)
  async answer(@CurrentUser() u: JwtUser, @Body() b: unknown) {
    const { mine } = parse(z.object({ mine: z.boolean() }), b);
    const sp = await this.prisma.studentProfile.findUnique({
      where: { userId: u.sub },
      select: { id: true, user: { select: { firstName: true, lastName: true, phone: true } }, group: { select: { name: true } } },
    });
    // Javob faqat savol ochiq bo'lsa yoziladi: takror bosish yoki eski ilova ustozga ikkinchi xabar yubormaydi
    if (sp && (await claimPending(this.prisma, u.sub, sp.id))) {
      await this.prisma.auditLog.create({
        data: { actorId: u.sub, action: "student.claim_answer", entity: "StudentProfile", entityId: sp.id, meta: { mine } },
      });
      if (!mine)
        await this.staff.alertOwners(
          `⚠️ <b>${esc(fullName(sp.user))}</b>${sp.group ? ` (${esc(sp.group.name)})` : ""} hisobiga telefon raqami orqali ulangan odam ilovada «bu men emas» dedi.\n` +
            `Raqam: ${esc(sp.user.phone ?? "yoʻq")}. Roʻyxatdagi raqam boshqa odamniki boʻlishi mumkin: oʻquvchini tekshiring.`,
        );
    }
    return this.users.me(u.sub);
  }
}
