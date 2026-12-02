import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { ESSAY_AI_PAUSED, MAX_ESSAY_PAGES, type EssayEntryDraft, type EssayEntryInput, type EssayEntryStudent } from "@onatili/shared";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { essayAi } from "../ai/essay/setup";
import { sniffImage } from "../billing/billing.service";
import { ENV, type Env } from "../config/env";
import { PrismaService } from "../prisma/prisma.service";
import { userSearchWhere } from "../users/user-search";
import { awaitsRequeue } from "./ai-pause";
import { EssaysService } from "./essays.service";

const fullName = (u: { firstName: string; lastName: string | null }) => [u.firstName, u.lastName].filter(Boolean).join(" ");

/**
 * Ustoz/yordamchi o'quvchining essesini admin panelda kiritadi (offline testsiz): varoq rasmlari yoki matn.
 * AI faqat «AI tekshirsin» bosilganda ishlaydi. O'quvchining kunlik limitiga kirmaydi, unga AI natijasi
 * yuborilmaydi: esse o'quvchiga ustoz baholagandan keyingina ko'rinadi (oxirgi so'z ustozda).
 */
@Injectable()
export class EssayEntryService {
  private readonly mediaRoot: string;
  constructor(
    private readonly prisma: PrismaService,
    private readonly essays: EssaysService,
    @Inject(ENV) private readonly env: Env,
  ) {
    this.mediaRoot = resolve(env.MEDIA_DIR);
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

  async create(actorId: string, d: EssayEntryInput): Promise<EssayEntryDraft> {
    const u = await this.prisma.user.findUnique({ where: { id: d.userId }, select: { role: true } });
    if (u?.role !== "STUDENT") throw new NotFoundException("O'quvchi topilmadi");
    const e = await this.prisma.essay.create({
      data: { userId: d.userId, mode: "AI", prompt: d.prompt, text: d.text, status: "DRAFT", enteredById: actorId },
    });
    await this.prisma.auditLog.create({
      data: { actorId, action: "essay.enter", entity: "Essay", entityId: e.id, meta: { userId: d.userId, text: !!d.text } },
    });
    return this.view(e);
  }

  async addPage(id: string, body: unknown): Promise<EssayEntryDraft> {
    if (!Buffer.isBuffer(body) || !body.length) throw new BadRequestException("Rasm yuboring");
    const ext = sniffImage(body);
    if (!ext) throw new BadRequestException("Faqat rasm (JPG, PNG, WEBP) qabul qilinadi");
    const e = await this.entered(id);
    if (e.status !== "DRAFT" || e.text) throw new ConflictException("Bu essega rasm qo'shib bo'lmaydi");
    if (e.imageUrls.length >= MAX_ESSAY_PAGES) throw new ConflictException(`Ko'pi bilan ${MAX_ESSAY_PAGES} ta varoq`);
    const rel = `essays/${id}/${Date.now()}.${ext}`;
    await mkdir(dirname(this.abs(rel)), { recursive: true });
    await writeFile(this.abs(rel), body);
    return this.view(await this.prisma.essay.update({ where: { id }, data: { imageUrls: { push: rel } } }));
  }

  /** «AI tekshirsin»: qoralama yoki AI xato bergan esse navbatga qo'yiladi */
  async check(actorId: string, id: string): Promise<EssayEntryDraft> {
    const e = await this.entered(id);
    if (e.status !== "DRAFT" && e.status !== "AI_FAILED") throw new ConflictException("Bu esse allaqachon tekshirilgan yoki tekshirilmoqda");
    if (e.status === "AI_FAILED" && awaitsRequeue(e)) throw new ConflictException(ESSAY_AI_PAUSED);
    if (!e.text && !e.imageUrls.length) throw new BadRequestException("Kamida bitta varoq rasmini yuklang yoki matnni yozing");
    const ai = essayAi(this.env);
    if (!ai || (!e.text && !ai.read)) throw new ConflictException("AI tekshiruvi hozircha o'chirilgan");
    const { count } = await this.prisma.essay.updateMany({
      where: { id, status: e.status },
      data: { status: "AI_CHECKING", error: null, aiError: null, createdAt: new Date() },
    });
    if (!count) throw new ConflictException("Esse o'zgardi, sahifani yangilang");
    await this.essays.enqueue(id, `${id}-${Date.now()}`);
    await this.prisma.auditLog.create({ data: { actorId, action: "essay.enter.check", entity: "Essay", entityId: id } });
    return { id, status: "AI_CHECKING", pages: e.imageUrls.length };
  }

  /** Bekor qilish: faqat hali tekshirilmagan (qoralama yoki AI xato bergan) esse */
  async remove(id: string) {
    const e = await this.entered(id);
    if (e.status !== "DRAFT" && e.status !== "AI_FAILED") throw new ConflictException("Tekshirilgan esseni o'chirib bo'lmaydi");
    await this.prisma.essay.delete({ where: { id } });
    await rm(join(this.mediaRoot, "essays", id), { recursive: true, force: true });
    return { ok: true };
  }

  private async entered(id: string) {
    const e = await this.prisma.essay.findFirst({ where: { id, enteredById: { not: null } } });
    if (!e) throw new NotFoundException("Esse topilmadi");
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
