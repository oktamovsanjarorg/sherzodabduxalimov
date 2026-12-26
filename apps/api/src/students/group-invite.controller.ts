import { Body, Controller, Delete, Get, HttpCode, Param, Post, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { parse } from "../admin/zod";
import { CurrentUser, type JwtUser, Perm, Public } from "../auth/decorators";
import { InternalGuard } from "../staff/internal.guard";
import { GroupInviteService } from "./group-invite.service";
import { botFrom } from "./students.controller";

/** Guruhga taklif havolasi: ko'rish, yaratish yoki almashtirish, o'chirish */
@Perm("GROUPS", "STUDENTS")
@Controller("admin/groups/:id/invite")
export class GroupInviteController {
  constructor(private readonly svc: GroupInviteService) {}

  @Get() get(@Param("id") id: string) {
    return this.svc.get(id);
  }

  @Post() @HttpCode(200) reset(@CurrentUser() u: JwtUser, @Param("id") id: string) {
    return this.svc.reset(u.sub, id);
  }

  @Delete() disable(@CurrentUser() u: JwtUser, @Param("id") id: string) {
    return this.svc.disable(u.sub, id);
  }
}

/** Bot (ichki): guruh havolasi bosildi */
@Controller("internal")
export class GroupJoinController {
  constructor(private readonly svc: GroupInviteService) {}

  @Public()
  @UseGuards(InternalGuard)
  @Post("join-group")
  @HttpCode(200)
  join(@Body() b: unknown) {
    const d = parse(z.object({ code: z.string().regex(/^[A-Za-z0-9_-]{1,62}$/), from: botFrom }), b);
    return this.svc.join(d.code, d.from);
  }
}
