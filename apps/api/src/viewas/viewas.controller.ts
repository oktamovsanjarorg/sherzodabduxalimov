import { Body, Controller, Get, HttpCode, Post, Query } from "@nestjs/common";
import { z } from "zod";
import { parse } from "../admin/zod";
import { CurrentUser, Roles, type JwtUser } from "../auth/decorators";
import { ViewAsService } from "./viewas.service";

/** Faqat ega (TEACHER). Yordamchi ruxsat berilgan bo'lsa ham o'tmaydi */
@Controller("admin/view-as")
@Roles("TEACHER")
export class ViewAsController {
  constructor(private readonly viewAs: ViewAsService) {}

  @Get("search")
  search(@Query("q") q?: string) {
    return this.viewAs.search(q);
  }

  /** Ko'rish tokenini beradi. POST, lekin ko'rish tokeni bilan chaqirib bo'lmaydi (servis rad etadi) */
  @Post()
  @HttpCode(200)
  open(@CurrentUser() u: JwtUser, @Body() b: unknown) {
    const d = parse(z.object({ userId: z.string().min(1).max(40) }), b);
    return this.viewAs.open(u, d.userId);
  }
}
