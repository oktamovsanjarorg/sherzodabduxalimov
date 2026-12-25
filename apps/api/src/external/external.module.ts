import { Body, Controller, Delete, Get, Global, HttpCode, Module, Param, ParseIntPipe, Patch, Post, Query, Res } from "@nestjs/common";
import type { FastifyReply } from "fastify";
import { z } from "zod";
import { externalLinkBody, externalNotifyBody } from "@onatili/shared";
import { parse } from "../admin/zod";
import { CurrentUser, type JwtUser, Perm } from "../auth/decorators";
import { ExternalEssayService } from "./external-essay.service";
import { ExternalFindService } from "./external-find.service";
import { ExternalImportService } from "./external-import.service";
import { ExternalKeyService } from "./external-key.service";
import { ExternalNoticeService } from "./external-notice.service";
import { ExternalMergeService } from "./external-merge.service";
import { ExternalRegradeService } from "./external-regrade.service";
import { ExternalStudentService } from "./external-student.service";
import { ExternalService } from "./external.service";
import { OfflineEssayAiService } from "./offline-essay-ai.service";
import { OfflineEssayController } from "./offline-essay.controller";
import { OfflineEssayReviewService } from "./offline-essay-review.service";
import { OfflineEssayService } from "./offline-essay.service";
import { importText } from "./import-text";
import { resultsXlsx } from "./results-xlsx";
import { attachment } from "../downloads/attachment";

// CSV: 300 o'quvchi x 200 savol ham 200 KB dan oshmaydi. Excel (.xlsx) va CSV fayl baytlari base64 da keladi
const csvBody = z
  .object({
    fileName: z.string().max(200),
    title: z.string().max(200).nullish().default(null),
    content: z.string().min(1).max(2_000_000).optional(),
    base64: z.string().min(1).max(1_000_000).optional(),
  })
  .refine((d) => d.content || d.base64, { message: "Fayl boʻsh" });
const importBody = (b: unknown) => {
  const d = parse(csvBody.and(z.object({ targetId: z.string().max(40).nullish() })), b);
  return { file: { fileName: d.fileName, title: d.title, content: importText(d) }, targetId: d.targetId ?? null };
};
const keyBody = z.object({
  changes: z
    .array(z.object({ q: z.number().int(), key: z.string().max(20).nullable() }))
    .min(1)
    .max(200),
});

/** Offline test natijalarini import qilish va tahlil: ustoz va yordamchi */
@Perm("EXTERNAL")
@Controller("admin/external-tests")
export class AdminExternalController {
  constructor(
    private readonly svc: ExternalService,
    private readonly essays: ExternalEssayService,
    private readonly finder: ExternalFindService,
    private readonly regrader: ExternalRegradeService,
    private readonly importer: ExternalImportService,
    private readonly keys: ExternalKeyService,
    private readonly merger: ExternalMergeService,
    private readonly notices: ExternalNoticeService,
  ) {}

  /** Kalitni o'zgartirish yoki savolni bekor qilish: test bali yangi kalit bilan qayta hisoblanadi, esse saqlanadi, xabar yuborilmaydi */
  @Patch(":id/key") key(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: unknown) {
    return this.keys.edit(u.sub, id, parse(keyBody, b).changes);
  }

  /** Takror yuklangan testdagi essalarni shu testga ko'chirib, takrorini korzinkaga tashlaydi */
  @Post(":id/merge") @HttpCode(200) merge(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: unknown) {
    return this.merger.merge(u.sub, id, parse(z.object({ sourceId: z.string().max(40) }), b).sourceId);
  }

  /** Saqlangan javoblardan qayta baholash (hozirgi formula va kiritilgan esse bilan); hech kimning bali pasaymaydi */
  @Post(":id/regrade") @HttpCode(200) regrade(@CurrentUser() u: JwtUser, @Param("id") id: string) {
    return this.regrader.regrade(u.sub, id);
  }

  /** Esse fayli (Excel/CSV): moslab qaytaradi, saqlamaydi */
  @Post(":id/essays/file") @HttpCode(200) essayFile(@Param("id") id: string, @Body() b: unknown) {
    return this.essays.fromFile(id, parse(z.object({ fileName: z.string().max(200), base64: z.string().min(1).max(1_000_000) }), b));
  }

  /** Yozma ish ballari (24 ballik mezon): bitta yoki bir yo'la */
  @Post(":id/essays") @HttpCode(200) setEssays(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: unknown) {
    const body = parse(z.object({ items: z.array(z.object({ resultId: z.string().max(40), score: z.number().nullable() })).max(1000) }), b);
    return this.essays.set(u.sub, id, body.items);
  }

  @Get() async list() {
    return { tests: await this.svc.list() };
  }

  @Get("ranking") ranking(@Query("days") days?: string) {
    const n = Number(days);
    return this.svc.ranking([30, 90, 365].includes(n) ? n : 0);
  }

  /** Barcha testlardan o'quvchini ism yoki @username bo'yicha topish */
  @Get("find") find(@Query("q") q?: string) {
    return this.finder.find(String(q ?? "").slice(0, 100));
  }

  /** targetId: fayl nomi boshqacha bo'lsa ham shu mavjud testni yangilaydi (esse saqlanadi) */
  @Post("csv/preview") @HttpCode(200) csvPreview(@Body() b: unknown) {
    const d = importBody(b);
    return this.importer.preview(this.importer.fromCsv(d.file), d.targetId);
  }

  @Post("csv/import") @HttpCode(200) csvImport(@CurrentUser() u: JwtUser, @Body() b: unknown) {
    const d = importBody(b);
    return this.importer.save(u.sub, this.importer.fromCsv(d.file), d.targetId);
  }

  @Get(":id") detail(@Param("id") id: string) {
    return this.svc.detail(id);
  }

  /** Barcha natijalar Excel faylda (botda yo'q o'quvchilarga berish, chop etish) */
  @Get(":id/results.xlsx") async resultsFile(@Param("id") id: string, @Res() res: FastifyReply) {
    const { file, name } = resultsXlsx(await this.svc.detail(id));
    return res
      .header("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
      .header("Content-Disposition", attachment(name))
      .header("Cache-Control", "private, no-store")
      .send(file);
  }

  @Patch(":id/results/:rid") link(@CurrentUser() u: JwtUser, @Param("id") id: string, @Param("rid") rid: string, @Body() b: unknown) {
    const d = parse(externalLinkBody, b);
    return this.svc.link(u.sub, id, rid, d.studentId, d.outsider ?? false);
  }

  /** Natijani yuborish: test qismi (standart) yoki yozma ish bilan umumiy natija. Har qism har o'quvchiga bir marta */
  @Post(":id/notify") @HttpCode(200) notify(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: unknown) {
    return this.notices.send(u.sub, id, parse(externalNotifyBody, b ?? {}).part);
  }

  /** Korzinkaga o'tkazadi: varaq rasmlari ham, baholar ham korzinkadan butunlay o'chirilguncha saqlanadi */
  @Delete(":id") remove(@CurrentUser() u: JwtUser, @Param("id") id: string) {
    return this.svc.remove(u.sub, id);
  }
}

/** O'quvchi: o'z offline test natijalari */
@Controller("me/external")
export class MyExternalController {
  constructor(
    private readonly svc: ExternalStudentService,
    private readonly essays: OfflineEssayService,
  ) {}

  @Get() mine(@CurrentUser() u: JwtUser) {
    return this.svc.mine(u.sub);
  }

  @Get(":id") one(@CurrentUser() u: JwtUser, @Param("id") id: string) {
    return this.svc.myDetail(u, id);
  }

  /** O'z esse varag'i (rasm) */
  @Get(":id/essay-pages/:n") async essayPage(
    @CurrentUser() u: JwtUser,
    @Param("id") id: string,
    @Param("n", ParseIntPipe) n: number,
    @Query("full") full: string | undefined,
    @Res() res: FastifyReply,
  ) {
    const r = await this.essays.myPage(u, id, n, full === "1");
    return res.header("Content-Type", r.mime).header("Cache-Control", "private, no-store").send(r.data);
  }
}

// Global: o'quvchi sahifasi va ota-ona ko'rinishi ham natijalarni oladi
@Global()
@Module({
  controllers: [AdminExternalController, MyExternalController, OfflineEssayController],
  providers: [
    ExternalService,
    ExternalStudentService,
    ExternalFindService,
    ExternalRegradeService,
    ExternalImportService,
    ExternalKeyService,
    ExternalMergeService,
    ExternalNoticeService,
    ExternalEssayService,
    OfflineEssayAiService,
    OfflineEssayService,
    OfflineEssayReviewService,
  ],
  exports: [ExternalService, ExternalStudentService],
})
export class ExternalModule {}
