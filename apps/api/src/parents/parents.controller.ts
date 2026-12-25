import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, HttpCode, Param, Post, Query, UseGuards } from "@nestjs/common";
import { canPreviewParents } from "@onatili/shared";
import { z } from "zod";
import { parse } from "../admin/zod";
import { CurrentUser, Public, type JwtUser, Perm, Roles } from "../auth/decorators";
import { InternalGuard } from "../staff/internal.guard";
import { ChildViewService } from "./child-view.service";
import { GroupInviteService } from "../students/group-invite.service";
import { ParentsService } from "./parents.service";

const from = z.object({ id: z.number().int().positive(), username: z.string().nullish(), first_name: z.string().min(1), last_name: z.string().nullish() });
const contact = z.object({ phone_number: z.string().min(5).max(20), user_id: z.number().int().optional() });

@Controller()
export class ParentsController {
  constructor(
    private readonly parents: ParentsService,
    private readonly childView: ChildViewService,
    private readonly groupInvites: GroupInviteService,
  ) {}

  // ---- bot (ichki) ----
  @Public()
  @UseGuards(InternalGuard)
  @Post("internal/user-phone")
  @HttpCode(200)
  userPhone(@Body() b: unknown) {
    const d = parse(z.object({ from, contact }), b);
    return this.parents.saveOwnPhone(d.from, d.contact);
  }

  @Public()
  @UseGuards(InternalGuard)
  @Post("internal/parent-link")
  @HttpCode(200)
  parentLink(@Body() b: unknown) {
    const d = parse(z.object({ code: z.string().regex(/^[0-9A-Fa-f]{8}$/), from, contact, relation: z.string().max(30).nullish() }), b);
    return this.parents.linkParent(d.code, d.from, d.contact, d.relation);
  }

  /** Ota-ona havolani ochdi: kod kontakt kelguncha bazada saqlanadi (bot qayta ishga tushsa ham) */
  @Public()
  @UseGuards(InternalGuard)
  @Post("internal/parent-pending")
  @HttpCode(200)
  parentPending(@Body() b: unknown) {
    const d = parse(z.object({ from, code: z.string().regex(/^[0-9A-Fa-f]{8}$/) }), b);
    return this.parents.setPending(d.from, d.code);
  }

  /** Bot: raqam tugma o'rniga matn qilib yozildi. Ota-ona yoki guruh havolasidan keyin raqam kutilyaptimi (o'chirmaydi) */
  @Public()
  @UseGuards(InternalGuard)
  @Post("internal/parent-pending/peek")
  @HttpCode(200)
  async peekPending(@Body() b: unknown) {
    const d = parse(z.object({ telegramId: z.number().int().positive() }), b);
    return { pending: (await this.parents.hasPending(d.telegramId)) || (await this.groupInvites.awaitsPhone(d.telegramId)) };
  }

  /** Kontakt keldi: kutilayotgan ota-ona kodi bo'lsa, qaytaradi va o'chiradi */
  @Public()
  @UseGuards(InternalGuard)
  @Post("internal/parent-pending/take")
  @HttpCode(200)
  takePending(@Body() b: unknown) {
    const d = parse(z.object({ telegramId: z.number().int().positive() }), b);
    return this.parents.takePending(d.telegramId);
  }

  // ---- o'quvchi va ota-ona ----
  @Get("me/parents")
  mine(@CurrentUser() u: JwtUser) {
    return this.parents.myParents(u.sub);
  }

  @Get("me/children")
  children(@CurrentUser() u: JwtUser) {
    return this.parents.myChildren(u.sub);
  }

  /** Xodimning «ota-ona ko'rinishi»: o'quvchini qidirib, uning ota-onasi ko'radigan panelni ochish uchun */
  @Roles("TEACHER", "ASSISTANT")
  @Get("me/children-preview")
  preview(@CurrentUser() u: JwtUser, @Query("q") q?: string) {
    if (!canPreviewParents(u)) throw new ForbiddenException("Buning uchun «Ota-onalar» va «Toʻlovlar» ruxsati kerak");
    return this.childView.search(q);
  }

  /** Ota-ona paneli: bitta farzand haqida hammasi (faqat tasdiqlangan ota-onaga) */
  @Get("me/children/:id")
  child(@CurrentUser() u: JwtUser, @Param("id") id: string) {
    return this.childView.detail(u, id);
  }

  // ---- admin ----
  @Perm("PARENTS")
  @Get("admin/parent-links")
  list(@Query("status") status?: string) {
    const s = status === "PENDING" || status === "APPROVED" || status === "REJECTED" ? status : undefined;
    return this.parents.list(s);
  }

  @Perm("PARENTS")
  @Post("admin/parent-links/:id/approve")
  @HttpCode(200)
  approve(@CurrentUser() u: JwtUser, @Param("id") id: string) {
    return this.parents.approve(u.sub, id);
  }

  @Perm("PARENTS")
  @Post("admin/parent-links/:id/reject")
  @HttpCode(200)
  reject(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: { reason?: unknown }) {
    if (typeof b?.reason !== "string") throw new BadRequestException("Sabab kerak");
    return this.parents.reject(u.sub, id, b.reason);
  }

  @Perm("PARENTS")
  @Delete("admin/parent-links/:id")
  removeLink(@CurrentUser() u: JwtUser, @Param("id") id: string) {
    return this.parents.remove(u.sub, id);
  }
}
