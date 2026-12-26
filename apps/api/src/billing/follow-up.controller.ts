import { BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, Post } from "@nestjs/common";
import { type FollowUps, relationOf, studentCalls } from "@onatili/shared";
import { z } from "zod";
import { parse } from "../admin/zod";
import { CurrentUser, type JwtUser, Perm } from "../auth/decorators";
import { PrismaService } from "../prisma/prisma.service";

const followUpInput = z.object({
  studentId: z.string().min(1),
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  kind: z.enum(["CALL", "MESSAGE", "PROMISE", "REASON"]),
  note: z.string().trim().max(500).nullish(),
  promisedAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullish(),
});
/** Oynada ko'rinadigan oxirgi yozuvlar: oy almashsa ham «maosh olgach» degani esda tursin */
const SHOWN = 10;

/** Qarzdor bilan ishlash: qo'ng'iroq, va'da, sabab (To'lovlar → «Toʻlamadi»). AI xulosa ham shu yozuvlarni o'qiydi */
@Perm("PAYMENTS")
@Controller("admin/payment-followups")
export class FollowUpController {
  constructor(private readonly prisma: PrismaService) {}

  @Get(":studentId") async list(@Param("studentId") studentId: string): Promise<FollowUps> {
    const s = await this.prisma.studentProfile.findUnique({
      where: { id: studentId },
      select: {
        contacts: { select: { relation: true, phone: true } },
        parents: { where: { status: "APPROVED" }, select: { relation: true, phone: true, parent: { select: { phone: true } } } },
        followUps: { orderBy: { createdAt: "desc" }, take: SHOWN, include: { createdBy: { select: { firstName: true } } } },
      },
    });
    if (!s) throw new NotFoundException("Oʻquvchi topilmadi");
    const { parents } = studentCalls({
      phone: null,
      info: { contacts: s.contacts.map((c) => ({ relation: relationOf(c.relation), phone: c.phone })) },
      parentList: s.parents.map((p) => ({ status: "APPROVED", relation: p.relation, phone: p.phone ?? p.parent.phone })),
    });
    const notes = s.followUps.map((f) => ({
      id: f.id,
      kind: f.kind,
      note: f.note,
      promisedAt: f.promisedAt?.toISOString().slice(0, 10) ?? null,
      by: f.createdBy?.firstName ?? null,
      createdAt: f.createdAt.toISOString(),
    }));
    return { parents, notes };
  }

  @Post() async add(@CurrentUser() u: JwtUser, @Body() b: unknown) {
    const d = parse(followUpInput, b);
    if (d.kind === "PROMISE" && !d.promisedAt) throw new BadRequestException("Vaʼda qilingan sanani tanlang");
    const sp = await this.prisma.studentProfile.count({ where: { id: d.studentId } });
    if (!sp) throw new NotFoundException("Oʻquvchi topilmadi");
    const f = await this.prisma.paymentFollowUp.create({
      data: {
        studentId: d.studentId,
        month: d.month,
        kind: d.kind,
        note: d.note || null,
        promisedAt: d.promisedAt ? new Date(`${d.promisedAt}T00:00:00Z`) : null,
        createdById: u.sub,
      },
    });
    return { id: f.id };
  }

  /** Xato yozuv ro'yxatdan chiqadi, matni auditda qoladi */
  @Delete(":id") async remove(@CurrentUser() u: JwtUser, @Param("id") id: string) {
    const f = await this.prisma.paymentFollowUp.findUnique({ where: { id } });
    const { count } = await this.prisma.paymentFollowUp.deleteMany({ where: { id, kind: { not: "BOT" } } });
    if (!f || !count) throw new NotFoundException("Yozuv topilmadi");
    const meta = { kind: f.kind, note: f.note, promisedAt: f.promisedAt?.toISOString() ?? null, at: f.createdAt.toISOString() };
    await this.prisma.auditLog.create({
      data: { actorId: u.sub, action: "payment.note-remove", entity: "StudentProfile", entityId: f.studentId, meta },
    });
    return { ok: true };
  }
}
