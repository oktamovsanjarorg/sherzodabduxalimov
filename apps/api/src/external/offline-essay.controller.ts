import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post, Put, Query, Res } from "@nestjs/common";
import { offlineEssayCheckBody, offlineEssayConfirmBody, offlineEssaySettingsBody } from "@onatili/shared";
import type { FastifyReply } from "fastify";
import { parse } from "../admin/zod";
import { CurrentUser, type JwtUser, Perm } from "../auth/decorators";
import { OfflineEssayAiService } from "./offline-essay-ai.service";
import { OfflineEssayReviewService } from "./offline-essay-review.service";
import { OfflineEssayService } from "./offline-essay.service";

/** Offline test essesi: varaq rasmi → AI taxminiy baho → ustoz tasdig'i. «Esselar» ruxsati */
@Perm("ESSAYS")
@Controller("admin/offline-essays")
export class OfflineEssayController {
  constructor(
    private readonly svc: OfflineEssayService,
    private readonly reviews: OfflineEssayReviewService,
    private readonly ai: OfflineEssayAiService,
  ) {}

  /** AI va ustoz: ustoz baholagan esselar bo'yicha AI qanchalik adashadi */
  @Get("agreement") agreement() {
    return this.reviews.agreement();
  }

  @Get("tests") tests() {
    return this.svc.tests();
  }

  @Get("tests/:testId") test(@Param("testId") testId: string) {
    return this.svc.testDetail(testId);
  }

  /** Esse mavzusi va «AI ham baholasin» */
  @Put("tests/:testId/settings") settings(@CurrentUser() u: JwtUser, @Param("testId") testId: string, @Body() b: unknown) {
    return this.ai.settings(u.sub, testId, parse(offlineEssaySettingsBody, b));
  }

  @Post("tests/:testId/check") @HttpCode(200) check(@CurrentUser() u: JwtUser, @Param("testId") testId: string, @Body() b: unknown) {
    return this.ai.check(u.sub, testId, parse(offlineEssayCheckBody, b ?? {}).resultIds);
  }

  @Get(":resultId") detail(@Param("resultId") resultId: string) {
    return this.svc.detail(resultId);
  }

  /** Tana: xom rasm baytlari */
  @Post(":resultId/pages") addPage(@CurrentUser() u: JwtUser, @Param("resultId") resultId: string, @Body() body: unknown) {
    return this.svc.addPage(u.sub, resultId, body);
  }

  @Delete(":resultId/pages/:n") removePage(@CurrentUser() u: JwtUser, @Param("resultId") resultId: string, @Param("n", ParseIntPipe) n: number) {
    return this.svc.removePage(u.sub, resultId, n);
  }

  @Get(":resultId/pages/:n") async page(
    @Param("resultId") resultId: string,
    @Param("n", ParseIntPipe) n: number,
    @Query("full") full: string | undefined,
    @Res() res: FastifyReply,
  ) {
    const r = await this.svc.page(resultId, n, full === "1");
    return res.header("Content-Type", r.mime).header("Cache-Control", "private, no-store").send(r.data);
  }

  /** Ustoz bahosi (12 band): yakuniy ball natijaga yoziladi */
  @Post(":resultId/confirm") @HttpCode(200) confirm(@CurrentUser() u: JwtUser, @Param("resultId") resultId: string, @Body() b: unknown) {
    return this.reviews.confirm(u.sub, resultId, parse(offlineEssayConfirmBody, b));
  }
}
