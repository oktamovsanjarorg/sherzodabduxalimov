import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import type { EssayStatus } from "@onatili/db";
import { ESSAY_AI_PAUSED, MAX_ESSAY_PAGES, type EssayEntryDraft, type EssayEntryInput, type EssayEntryStudent } from "@onatili/shared";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { essayAi } from "../ai/essay/setup";
import { sniffImage } from "../billing/billing.service";
import { ENV, type Env } from "../config/env";
import { PrismaService } from "../prisma/prisma.service";
import { TrashService } from "../trash/trash.service";
import { userSearchWhere } from "../users/user-search";
import { awaitsRequeue } from "./ai-pause";
import { EssaysService } from "./essays.service";

const fullName = (u: { firstName: string; lastName: string | null }) => [u.firstName, u.lastName].filter(Boolean).join(" ");
/** Varoq qo'shish/o'chirish mumkin bo'lgan holatlar (hali hech kim baholamagan) */
const EDITABLE: EssayStatus[] = ["DRAFT", "AI_FAILED"];
const teacherReviewed = { reviews: { some: { source: "TEACHER" as const } } };

/**
 * Ustoz/yordamchi o'quvchining qog'ozdagi essesini admin panelda kiritadi (offline testsiz): varoq rasmlari.
 * Baholashni ustoz tanlaydi: «AI tekshirsin» (faqat bosilganda) yoki o'zi baholaydi.
 * O'quvchining kunlik limitiga kirmaydi, unga AI natijasi yuborilmaydi: esse o'quvchiga ustoz baholagandan keyingina ko'rinadi.
 */
@Injectable()
export class EssayEntryService {
  private readonly mediaRoot: string;
  constructor(
    private readonly prisma: PrismaService,
    private readonly essays: EssaysService,
    private readonly trash: TrashService,
    @Inject(ENV) private readonly env: Env,
  ) {
    this.mediaRoot = resolve(env.MEDIA_DIR);
  }

  get aiEnabled() {
    return !!essayAi(this.env)?.read;
  }

  async students(q: string): Promise<EssayEntryStudent[]> {
    const search = userSearchWhere(q);
    if (!search) return [];
    const rows = await this.prisma.user.findMany({
      where: { role: "STUDENT", ...search },
      orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
      take: 20,
      select: { id: true, firstName: true, lastName: true, username: true, student: { select: { group: { select: { name: true } } } } },
    });
    return rows.map((u) => ({ userId: u.id, name: fullName(u), username: u.username, group: u.student?.group?.name ?? null }));
  }

  async create(actorId: string, d: EssayEntryInput & { batchId?: string }): Promise<EssayEntryDraft> {
    const u = await this.prisma.user.findUnique({ where: { id: d.userId }, select: { role: true } });
    if (u?.role !== "STUDENT") throw new NotFoundException("O'quvchi topilmadi");
    const e = await this.prisma.essay.create({
      data: { userId: d.userId, mode: "AI", prompt: d.prompt, status: "DRAFT", enteredById: actorId, batchId: d.batchId },
    });
    await this.prisma.auditLog.create({ data: { actorId, action: "essay.enter", entity: "Essay", entityId: e.id, meta: { userId: d.userId } } });
    return this.view(e);
  }

  async addPage(id: string, body: unknown): Promise<EssayEntryDraft> {
    if (!Buffer.isBuffer(body) || !body.length) throw new BadRequestException("Rasm yuboring");
    const ext = sniffImage(body);
    if (!ext) throw new BadRequestException("Faqat rasm (JPG, PNG, WEBP) qabul qilinadi");
    const e = await this.editable(id);
    if (e.imageUrls.length >= MAX_ESSAY_PAGES) throw new ConflictException(`Ko'pi bilan ${MAX_ESSAY_PAGES} ta varoq`);
    const rel = `essays/${id}/${Date.now()}.${ext}`;
    await mkdir(dirname(this.abs(rel)), { recursive: true });
    await writeFile(this.abs(rel), body);
    // Varoq o'zgardi: eski AI xatosi endi tegishli emas
    return this.view(await this.prisma.essay.update({ where: { id }, data: { imageUrls: { push: rel }, status: "DRAFT", error: null, text: null } }));
  }

  async removePage(id: string, n: number): Promise<EssayEntryDraft> {
    const e = await this.editable(id);
    const rel = e.imageUrls[n];
    if (!rel) throw new NotFoundException("Varoq topilmadi");
    const { count } = await this.prisma.essay.updateMany({
      where: { id, status: { in: EDITABLE }, imageUrls: { equals: e.imageUrls } },
      data: { imageUrls: e.imageUrls.filter((_, i) => i !== n), status: "DRAFT", error: null, text: null },
    });
    if (!count) throw new ConflictException("Varoqlar o'zgardi, sahifani yangilang");
    await rm(this.abs(rel), { force: true });
    return { id, status: "DRAFT", pages: e.imageUrls.length - 1 };
  }

  /**
   * «AI tekshirsin»: varoqli, hali AI ko'rmagan esse navbatga qo'yiladi. Ustoz o'zi baholagan bo'lsa ham mumkin:
   * ustoz bahosi joyida qoladi, AI bahosi yonida chiqadi («ko'r» solishtiruv)
   */
  async check(actorId: string, id: string, audit = true): Promise<EssayEntryDraft> {
    const e = await this.prisma.essay.findFirst({
      where: { id, enteredById: { not: null } },
      include: { reviews: { select: { source: true } } },
    });
    if (!e) throw new NotFoundException("Esse topilmadi");
    const hasAi = e.reviews.some((r) => r.source === "AI");
    if (!EDITABLE.includes(e.status) && !(e.status === "REVIEWED" && !hasAi))
      throw new ConflictException("Bu esse allaqachon AI'da tekshirilgan yoki tekshirilmoqda");
    if (e.status === "AI_FAILED" && awaitsRequeue(e)) throw new ConflictException(ESSAY_AI_PAUSED);
    if (!e.imageUrls.length) throw new BadRequestException("Avval varoq rasmini yuklang");
    if (!this.aiEnabled) throw new ConflictException("AI tekshiruvi hozircha o'chirilgan");
    const { count } = await this.prisma.essay.updateMany({
      where: { id, status: e.status },
      data: { status: "AI_CHECKING", error: null, aiError: null },
    });
    if (!count) throw new ConflictException("Esse o'zgardi, sahifani yangilang");
    await this.essays.enqueue(id, `${id}-${Date.now()}`);
    if (audit) await this.prisma.auditLog.create({ data: { actorId, action: "essay.enter.check", entity: "Essay", entityId: id } });
    return { id, status: "AI_CHECKING", pages: e.imageUrls.length };
  }

  /**
   * O'chirish (noto'g'ri varoq, boshqa o'quvchiga kiritilgan, adashib baholangan): istalgan paytda, AI tekshirayotganidan tashqari.
   * Baholangan (AI yoki ustoz) esse korzinkaga tushadi (30 kun ichida tiklanadi); hali baholanmagani butunlay o'chadi —
   * varoqni qayta suratga olish oson, kiritish oynasi chala yuklanganni ham shu yo'l bilan tozalaydi
   */
  async remove(actorId: string, id: string) {
    const e = await this.prisma.essay.findFirst({
      where: { id, enteredById: { not: null } },
      select: {
        id: true,
        status: true,
        prompt: true,
        imageUrls: true,
        _count: { select: { reviews: true } },
        user: { select: { firstName: true, lastName: true } },
      },
    });
    if (!e) throw new NotFoundException("Esse topilmadi");
    if (e.status === "AI_CHECKING") throw new ConflictException("AI tekshirmoqda: tugagach o'chiring");
    if (!e._count.reviews) {
      await this.prisma.essay.deleteMany({ where: { id, status: e.status } });
      await rm(join(this.mediaRoot, "essays", id), { recursive: true, force: true });
      return { ok: true, trashed: false };
    }
    const title = `${fullName(e.user)} essesi: «${e.prompt.slice(0, 60)}»`;
    await this.trash.remove({ kind: "ESSAY", id, title, actorId });
    await this.prisma.auditLog.create({ data: { actorId, action: "essay.enter.delete", entity: "Essay", entityId: id, meta: { pages: e.imageUrls.length } } });
    return { ok: true, trashed: true };
  }

  /** Ustoz kiritgan, hali baholanmagan (qoralama yoki AI xato bergan) esse */
  private async editable(id: string) {
    const e = await this.prisma.essay.findFirst({ where: { id, enteredById: { not: null } } });
    if (!e) throw new NotFoundException("Esse topilmadi");
    if (!EDITABLE.includes(e.status) || (await this.prisma.essay.count({ where: { id, ...teacherReviewed } })))
      throw new ConflictException("Baholangan yoki tekshirilayotgan esseni o'zgartirib bo'lmaydi");
    return e;
  }

  private view(e: { id: string; status: EssayEntryDraft["status"]; imageUrls: string[] }): EssayEntryDraft {
    return { id: e.id, status: e.status, pages: e.imageUrls.length };
  }

  private abs(rel: string) {
    const p = resolve(join(this.mediaRoot, rel));
    if (!p.startsWith(join(this.mediaRoot, "essays") + "/")) throw new Error("bad essay path");
    return p;
  }
}
