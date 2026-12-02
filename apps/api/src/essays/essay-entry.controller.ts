import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query } from "@nestjs/common";
import { essayEntryInput } from "@onatili/shared";
import { parse } from "../admin/zod";
import { CurrentUser, type JwtUser, Perm } from "../auth/decorators";
import { EssayEntryService } from "./essay-entry.service";

/** Ustoz va yordamchi: o'quvchining essesini offline testsiz kiritib, AI'ga tekshirtirish */
@Perm("ESSAYS")
@Controller("admin/essay-entry")
export class AdminEssayEntryController {
  constructor(private readonly svc: EssayEntryService) {}

  @Get("students") students(@Query("q") q?: string) {
    return this.svc.students((q ?? "").slice(0, 100));
  }

  @Post() create(@CurrentUser() u: JwtUser, @Body() b: unknown) {
    return this.svc.create(u.sub, parse(essayEntryInput, b));
  }

  /** Tana: xom rasm baytlari */
  @Post(":id/pages") addPage(@Param("id") id: string, @Body() body: unknown) {
    return this.svc.addPage(id, body);
  }

  @Post(":id/check") @HttpCode(200) check(@CurrentUser() u: JwtUser, @Param("id") id: string) {
    return this.svc.check(u.sub, id);
  }

  @Delete(":id") remove(@Param("id") id: string) {
    return this.svc.remove(id);
  }
}
