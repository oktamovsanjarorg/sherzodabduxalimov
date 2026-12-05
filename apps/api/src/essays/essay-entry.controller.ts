import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post, Put, Query } from "@nestjs/common";
import { essayBatchInput, essayBatchPromptInput, essayEntryInput } from "@onatili/shared";
import { parse } from "../admin/zod";
import { CurrentUser, type JwtUser, Perm } from "../auth/decorators";
import { EssayBatchService } from "./essay-batch.service";
import { EssayEntryService } from "./essay-entry.service";

/** Ustoz va yordamchi: o'quvchining qog'ozdagi essesini offline testsiz kiritish (varoq rasmlari) */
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

  @Delete(":id/pages/:n") removePage(@CurrentUser() u: JwtUser, @Param("id") id: string, @Param("n", ParseIntPipe) n: number) {
    return this.svc.removePage(u.sub, id, n);
  }

  @Post(":id/check") @HttpCode(200) check(@CurrentUser() u: JwtUser, @Param("id") id: string) {
    return this.svc.check(u.sub, id);
  }

  @Delete(":id") remove(@CurrentUser() u: JwtUser, @Param("id") id: string) {
    return this.svc.remove(u.sub, id);
  }
}

/** Guruh essesi: guruhga bitta mavzu, har o'quvchining varoqlari; AI faqat bosilganda */
@Perm("ESSAYS")
@Controller("admin/essay-batches")
export class AdminEssayBatchController {
  constructor(private readonly svc: EssayBatchService) {}

  @Get("groups") groups() {
    return this.svc.groups();
  }

  @Get() list() {
    return this.svc.list();
  }

  @Post() create(@CurrentUser() u: JwtUser, @Body() b: unknown) {
    return this.svc.create(u.sub, parse(essayBatchInput, b));
  }

  @Get(":id") detail(@Param("id") id: string) {
    return this.svc.detail(id);
  }

  @Put(":id/prompt") prompt(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: unknown) {
    return this.svc.setPrompt(u.sub, id, parse(essayBatchPromptInput, b).prompt);
  }

  /** Tana: xom rasm baytlari */
  @Post(":id/students/:userId/pages") addPage(@CurrentUser() u: JwtUser, @Param("id") id: string, @Param("userId") userId: string, @Body() body: unknown) {
    return this.svc.addPage(u.sub, id, userId, body);
  }

  @Post(":id/publish") @HttpCode(200) publish(@CurrentUser() u: JwtUser, @Param("id") id: string) {
    return this.svc.publish(u.sub, id);
  }

  @Post(":id/check") @HttpCode(200) check(@CurrentUser() u: JwtUser, @Param("id") id: string) {
    return this.svc.check(u.sub, id);
  }

  @Delete(":id") remove(@CurrentUser() u: JwtUser, @Param("id") id: string) {
    return this.svc.remove(u.sub, id);
  }
}
