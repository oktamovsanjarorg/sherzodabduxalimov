import { Body, Controller, ForbiddenException, Get, HttpCode, Injectable, Module, Post, Query, Res, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { effectivePermissions, type Permission } from "@onatili/shared";
import { randomUUID } from "node:crypto";
import type { FastifyReply } from "fastify";
import { z } from "zod";
import { CurrentUser, type JwtUser, Public, Roles } from "../auth/decorators";
import { attachment } from "./attachment";
import { ExportModule } from "../export/export.module";
import { ExportService } from "../export/export.service";
import { ExternalService } from "../external/external.service";
import { resultsXlsx } from "../external/results-xlsx";
import { NotifyService } from "../notify/notify.service";
import { esc } from "../notify/telegram";
import { PrismaService } from "../prisma/prisma.service";
import { parse } from "../admin/zod";

const TTL = "2m";
const PURPOSE = "download";
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

type Built = { file: Buffer; name: string; mime: string; caption: string };
type Actor = { sub: string; role: "TEACHER" | "ASSISTANT" | string; permissions: readonly string[] };
/** Yuklab olinadigan fayl turi: kim ola oladi va qanday yasaladi. Yangi tur shu yerga qo'shiladi */
type Kind = { allowed: (a: Actor) => boolean; build: (id: string, actorId: string) => Promise<Built> };

const hasPerm = (a: Actor, p: Permission) => effectivePermissions(a.role as never, a.permissions).includes(p);

/**
 * Faylni brauzer blob qilib emas, oddiy havola bilan yuklash: Edge/Chrome ham, Telegram ichidagi brauzer ham
 * (downloadFile/openLink faqat havola oladi) shunday saqlaydi. Havola 2 daqiqalik, bitta tur va id uchun.
 * Fayl berilganda adminning o'ziga bot orqali ham hujjat qilib yuboriladi (fon ishi, navbat orqali).
 */
@Injectable()
export class DownloadsService {
  private readonly kinds: Record<string, Kind>;
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    private readonly notify: NotifyService,
    external: ExternalService,
    exporter: ExportService,
  ) {
    this.kinds = {
      "external-results": {
        allowed: (a) => hasPerm(a, "EXTERNAL"),
        build: async (id) => {
          const t = await external.detail(id);
          const { file, name } = resultsXlsx(t);
          return { file, name, mime: XLSX, caption: `📊 <b>${esc(t.title)}</b>\n${(t.takenAt ?? "").slice(0, 10)} · natijalar (Excel)`.trim() };
        },
      },
      "export-all": {
        allowed: (a) => a.role === "TEACHER",
        build: async (_id, actorId) => {
          const { file, name } = await exporter.workbook(actorId);
          return { file, name, mime: XLSX, caption: `🗂 <b>Hamma ma'lumot</b> (Excel)\n${new Date().toISOString().slice(0, 10)}` };
        },
      },
    };
  }

  private async actor(sub: string) {
    const u = await this.prisma.user.findUnique({ where: { id: sub }, select: { id: true, role: true, permissions: true, isBlocked: true, telegramId: true } });
    if (!u || u.isBlocked) throw new ForbiddenException("Ruxsat yo'q");
    return { sub: u.id, role: u.role, permissions: u.permissions, telegramId: u.telegramId };
  }

  /** bot: admin botda bo'lsa, fayl yuklanganda unga ham yuboriladi */
  async link(userId: string, kind: string, id: string) {
    const k = this.kinds[kind];
    const a = await this.actor(userId);
    if (!k || !k.allowed(a)) throw new ForbiddenException("Ruxsat yo'q");
    const t = await this.jwt.signAsync({ sub: a.sub, kind, id, purpose: PURPOSE, jti: randomUUID() }, { expiresIn: TTL });
    return { url: `/api/admin/downloads/file?t=${encodeURIComponent(t)}`, bot: a.telegramId !== null };
  }

  async open(token: string | undefined) {
    let p: { sub?: string; kind?: string; id?: string; purpose?: string; jti?: string };
    try {
      p = await this.jwt.verifyAsync(String(token ?? ""));
    } catch {
      throw new UnauthorizedException("Havola eskirgan: yuklash tugmasini qayta bosing");
    }
    const k = p.kind ? this.kinds[p.kind] : undefined;
    if (p.purpose !== PURPOSE || !p.sub || !k) throw new UnauthorizedException("Havola yaroqsiz");
    const a = await this.actor(p.sub);
    if (!k.allowed(a)) throw new ForbiddenException("Ruxsat yo'q");
    const built = await k.build(p.id ?? "", a.sub);
    // Botga yuborish fon ishi: yuklashni sekinlashtirmaydi, xato bo'lsa ham yuklash buzilmaydi. jti: qayta ochilsa ikki marta ketmaydi
    void this.notify
      .sendDocument(a.telegramId, built.file, built.name, built.caption, `doc-${p.jti ?? p.sub}`)
      .catch((e: Error) => console.warn(`[download] bot: ${e.message}`));
    return built;
  }
}

@Roles("TEACHER", "ASSISTANT")
@Controller("admin/downloads")
export class DownloadsController {
  constructor(private readonly svc: DownloadsService) {}

  @Post("link") @HttpCode(200) link(@CurrentUser() u: JwtUser, @Body() b: unknown) {
    const d = parse(z.object({ kind: z.string().max(40), id: z.string().max(40).default("") }), b);
    return this.svc.link(u.sub, d.kind, d.id);
  }

  /** JWT'siz: kirish faqat URL'dagi imzo orqali; ruxsat har safar hozirgi holatda tekshiriladi */
  @Public() @Get("file") async file(@Query("t") t: string | undefined, @Res() res: FastifyReply) {
    const f = await this.svc.open(t);
    return res.header("Content-Type", f.mime).header("Content-Disposition", attachment(f.name)).header("Cache-Control", "private, no-store").send(f.file);
  }
}

@Module({ imports: [ExportModule], controllers: [DownloadsController], providers: [DownloadsService] })
export class DownloadsModule {}
