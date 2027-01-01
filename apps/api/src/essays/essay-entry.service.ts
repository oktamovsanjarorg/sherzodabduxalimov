import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import type { EssayStatus } from "@onatili/db";
import { ESSAY_AI_PAUSED, MAX_ESSAY_PAGES, type EssayAnnotations, type EssayEntryDraft, type EssayEntryInput, type EssayEntryStudent } from "@onatili/shared";
import { join, resolve } from "node:path";
import { essayAi } from "../ai/essay/setup";
import { sniffImage } from "../billing/billing.service";
import { ENV, type Env } from "../config/env";
import { pageName } from "../media/page-name";
import { PrismaService } from "../prisma/prisma.service";
import { TrashService } from "../trash/trash.service";
import { userSearchWhere } from "../users/user-search";
import { awaitsRequeue } from "./ai-pause";
import { EssaysService } from "./essays.service";
import { savePage, removePageFiles } from "../media/page-image";

const fullName = (u: { firstName: string; lastName: string | null }) => [u.firstName, u.lastName].filter(Boolean).join(" ");
/** AI'ga yuborish mumkin bo'lgan holatlar (qoralama yoki AI xato bergan) */
const EDITABLE: EssayStatus[] = ["DRAFT", "AI_FAILED"];

/**
 * Ustoz/yordamchi o'quvchining qog'ozdagi essesini admin panelda kiritadi (offline testsiz): varaq rasmlari.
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
    if (u?.role !== "STUDENT") throw new NotFoundException("Oʻquvchi topilmadi");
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
    if (e.imageUrls.length >= MAX_ESSAY_PAGES) throw new ConflictException(`Koʻpi bilan ${MAX_ESSAY_PAGES} ta varaq`);
    const base = `essays/${id}/${pageName()}`;
    const rel = `${base}.${await savePage(this.abs(base), body, ext)}`;
    // Baholanmagan: varaq o'zgardi, eski AI xatosi endi tegishli emas. Baholangan: baho va holat joyida (ustoz kerak bo'lsa qayta baholaydi)
    const data = e.graded ? { imageUrls: { push: rel } } : { imageUrls: { push: rel }, status: "DRAFT" as const, error: null, text: null };
    // push atomar: bir vaqtda yuklangan ikki varaq ikkalasi ham qo'shiladi
    const { count } = await this.prisma.essay.updateMany({ where: { id, status: e.status }, data });
    if (!count) {
      await removePageFiles(this.abs(rel));
      throw new ConflictException("Esse oʻzgardi, sahifani yangilang");
    }
    return this.view(await this.prisma.essay.findUniqueOrThrow({ where: { id } }));
  }

  /** Varaqni o'chirish (adashib olingan rasm): baholangan essedan ham, AI tekshirayotganidan tashqari */
  async removePage(actorId: string, id: string, n: number): Promise<EssayEntryDraft> {
    const e = await this.editable(id);
    const rel = e.imageUrls[n];
    if (!rel) throw new NotFoundException("Varaq topilmadi");
    if (e.graded && e.imageUrls.length === 1) throw new ConflictException("Baholangan essening yagona varagʻi: oʻrniga esseni oʻchiring");
    const imageUrls = e.imageUrls.filter((_, i) => i !== n);
    // Ustozning varaq ustidagi belgilari varaq tartibida: o'chgan varaqniki ham olib tashlanadi
    const ann = e.annotations as EssayAnnotations | null;
    const annotations = ann?.pages.length ? { ...ann, pages: ann.pages.filter((_, i) => i !== n) } : undefined;
    const data = e.graded ? { imageUrls, annotations } : { imageUrls, annotations, status: "DRAFT" as const, error: null, text: null };
    const { count } = await this.prisma.essay.updateMany({ where: { id, status: e.status, imageUrls: { equals: e.imageUrls } }, data });
    if (!count) throw new ConflictException("Varaqlar oʻzgardi, sahifani yangilang");
    if (e.graded) await this.shiftAiMarks(id, n);
    // Rasm fayli o'chmaydi: qaysi varaq ekani jurnalda qoladi
    await this.prisma.auditLog.create({ data: { actorId, action: "essay.enter.page.delete", entity: "Essay", entityId: id, meta: { n, file: rel } } });
    return { id, status: e.graded ? e.status : "DRAFT", pages: imageUrls.length };
  }

  /**
   * «AI tekshirsin»: varaqli, hali AI ko'rmagan esse navbatga qo'yiladi. Ustoz o'zi baholagan bo'lsa ham mumkin:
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
      throw new ConflictException("Bu esse allaqachon AIʼda tekshirilgan yoki tekshirilmoqda");
    if (e.status === "AI_FAILED" && awaitsRequeue(e)) throw new ConflictException(ESSAY_AI_PAUSED);
    if (!e.imageUrls.length) throw new BadRequestException("Avval varaq rasmini yuklang");
    if (!this.aiEnabled) throw new ConflictException("AI tekshiruvi hozircha oʻchirilgan");
    const { count } = await this.prisma.essay.updateMany({
      where: { id, status: e.status },
      data: { status: "AI_CHECKING", error: null, aiError: null },
    });
    if (!count) throw new ConflictException("Esse oʻzgardi, sahifani yangilang");
    await this.essays.enqueue(id, `${id}-${Date.now()}`);
    if (audit) await this.prisma.auditLog.create({ data: { actorId, action: "essay.enter.check", entity: "Essay", entityId: id } });
    return { id, status: "AI_CHECKING", pages: e.imageUrls.length };
  }

  /**
   * O'chirish (noto'g'ri varaq, boshqa o'quvchiga kiritilgan, adashib baholangan): istalgan paytda, AI tekshirayotganidan tashqari.
   * Varagʻi yoki bahosi bor esse korzinkaga tushadi va istalgan payt tiklanadi; ichi boʻsh yozuv (birinchi varaq yuklanmagan) shunchaki ketadi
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
    if (e.status === "AI_CHECKING") throw new ConflictException("AI tekshirmoqda: tugagach oʻchiring");
    // Shart soʻrovning oʻzida: shu orada varaq qoʻshilgan boʻlsa, korzinkaga oʻtadi. Varaqsiz yozuvda ustun NULL ham boʻladi
    if (!e._count.reviews && !e.imageUrls.length) {
      const { count } = await this.prisma.essay.deleteMany({
        where: { id, status: e.status, OR: [{ imageUrls: { equals: null } }, { imageUrls: { isEmpty: true } }] },
      });
      if (count) return { ok: true, trashed: false };
    }
    const title = `${fullName(e.user)} essesi: «${e.prompt.slice(0, 60)}»`;
    await this.trash.remove({ kind: "ESSAY", id, title, actorId });
    await this.prisma.auditLog.create({ data: { actorId, action: "essay.enter.delete", entity: "Essay", entityId: id, meta: { pages: e.imageUrls.length } } });
    return { ok: true, trashed: true };
  }

  /** AI belgilari ham varaq tartibida: o'chgan varaqniki olib tashlanadi, keyingilari bittaga suriladi */
  private async shiftAiMarks(id: string, n: number) {
    const r = await this.prisma.essayReview.findFirst({ where: { essayId: id, source: "AI" }, select: { id: true, annotations: true } });
    const a = r?.annotations as EssayAnnotations | null | undefined;
    if (!r || !a?.pages?.length) return;
    await this.prisma.essayReview.update({ where: { id: r.id }, data: { annotations: { ...a, pages: a.pages.filter((_, i) => i !== n) } } });
  }

  /** Ustoz kiritgan esse, AI tekshirayotgan paytdan tashqari. graded: AI yoki ustoz baholagan */
  private async editable(id: string) {
    const e = await this.prisma.essay.findFirst({ where: { id, enteredById: { not: null } }, include: { _count: { select: { reviews: true } } } });
    if (!e) throw new NotFoundException("Esse topilmadi");
    if (e.status === "AI_CHECKING") throw new ConflictException("AI tekshirmoqda: tugagach oʻzgartiring");
    return { ...e, graded: e._count.reviews > 0 };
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
