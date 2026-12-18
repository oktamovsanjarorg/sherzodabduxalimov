import { Controller, ForbiddenException, Get, HttpCode, Param, Post, Query, Res, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { effectivePermissions } from "@onatili/shared";
import type { FastifyReply } from "fastify";
import { CurrentUser, type JwtUser, Perm, Public } from "../auth/decorators";
import { PrismaService } from "../prisma/prisma.service";
import { ExternalService } from "./external.service";
import { resultsXlsx } from "./results-xlsx";

const TTL = "2m";
const PURPOSE = "external-results-xlsx";

/** Content-Disposition: oddiy nom (eski brauzerlar) + UTF-8 nom (RFC 5987) */
export const attachment = (name: string) =>
  `attachment; filename="${name.replace(/[^\x20-\x7E]/g, "_").replace(/["\\]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(name)}`;

/**
 * Excel'ni brauzer blob qilib emas, oddiy havola bilan yuklaydi: Edge/Chrome ham, Telegram ichidagi
 * brauzer ham (downloadFile/openLink faqat havola oladi) shunday saqlaydi. Havola 2 daqiqalik, faqat shu test uchun.
 */
@Controller("admin/external-tests")
export class ResultsDownloadController {
  constructor(
    private readonly svc: ExternalService,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  @Perm("EXTERNAL") @Post(":id/results-link") @HttpCode(200) async link(@CurrentUser() u: JwtUser, @Param("id") id: string) {
    const t = await this.jwt.signAsync({ sub: u.sub, id, purpose: PURPOSE }, { expiresIn: TTL });
    return { url: `/api/admin/external-tests/${id}/results-file?t=${encodeURIComponent(t)}` };
  }

  /** Imzolangan havola bo'yicha fayl: hisob va ruxsat hozirgi holatda tekshiriladi */
  @Public() @Get(":id/results-file") async file(@Param("id") id: string, @Query("t") t: string | undefined, @Res() res: FastifyReply) {
    let p: { sub?: string; id?: string; purpose?: string };
    try {
      p = await this.jwt.verifyAsync(String(t ?? ""));
    } catch {
      throw new UnauthorizedException("Havola eskirgan: Excel tugmasini qayta bosing");
    }
    if (p.purpose !== PURPOSE || p.id !== id || !p.sub) throw new UnauthorizedException("Havola yaroqsiz");
    const u = await this.prisma.user.findUnique({ where: { id: p.sub }, select: { role: true, permissions: true, isBlocked: true } });
    if (!u || u.isBlocked || !effectivePermissions(u.role, u.permissions).includes("EXTERNAL")) throw new ForbiddenException("Ruxsat yoʻq");
    const { file, name } = resultsXlsx(await this.svc.detail(id));
    return res
      .header("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
      .header("Content-Disposition", attachment(name))
      .header("Cache-Control", "private, no-store")
      .send(file);
  }
}
