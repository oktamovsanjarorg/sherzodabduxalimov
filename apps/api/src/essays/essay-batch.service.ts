import { ConflictException, HttpException, Injectable, NotFoundException } from "@nestjs/common";
import { VoiceService } from "../voice/voice.service";
import { Prisma } from "@onatili/db";
import {
  ESSAY_AI_PAUSED,
  ESSAY_MAX_SCORE,
  formatScore,
  type EssayBatchCheckResult,
  type EssayBatchDetail,
  type EssayBatchGroup,
  type EssayBatchInput,
  type EssayBatchPublishResult,
  type EssayBatchRow,
  type EssayBatchSummary,
  type EssayEntryDraft,
} from "@onatili/shared";
import { NotifyService } from "../notify/notify.service";
import { esc } from "../notify/telegram";
import { PrismaService } from "../prisma/prisma.service";
import { EssayEntryService } from "./essay-entry.service";

const fullName = (u: { firstName: string; lastName: string | null }) => [u.firstName, u.lastName].filter(Boolean).join(" ");
const phone4 = (p: string | null) => p?.replace(/\D/g, "").slice(-4) || null;
const member = { id: true, firstName: true, lastName: true, phone: true, telegramId: true } as const;

const essaySelect = {
  id: true,
  userId: true,
  status: true,
  imageUrls: true,
  error: true,
  user: { select: { student: { select: { groupId: true } } } },
  reviews: { select: { source: true, totalScore: true } },
} satisfies Prisma.EssaySelect;
type BatchEssay = Prisma.EssayGetPayload<{ select: typeof essaySelect }>;

const score = (e: BatchEssay, source: "AI" | "TEACHER") => e.reviews.find((r) => r.source === source)?.totalScore ?? null;

/**
 * Guruh essesi: guruhga bitta mavzu, har o'quvchining qog'oz varaqlari. Esse o'quvchiga birinchi varaq
 * yuklanganda yaratiladi (ustoz kiritgan esse sifatida). AI faqat ustoz «AI'ga yuborish»ni bosganda ishlaydi.
 */
@Injectable()
export class EssayBatchService {
  constructor(
    private readonly voices: VoiceService,
    private readonly prisma: PrismaService,
    private readonly entry: EssayEntryService,
    private readonly notify: NotifyService,
  ) {}

  async groups(): Promise<EssayBatchGroup[]> {
    const rows = await this.prisma.group.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, _count: { select: { students: { where: { user: { role: "STUDENT" } } } } } },
    });
    return rows.map((g) => ({ id: g.id, name: g.name, students: g._count.students }));
  }

  async list(): Promise<EssayBatchSummary[]> {
    const rows = await this.prisma.essayBatch.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        createdBy: { select: { firstName: true, lastName: true } },
        group: { select: { _count: { select: { students: { where: { user: { role: "STUDENT" } } } } } } },
        essays: { select: essaySelect },
      },
    });
    // Guruhdan chiqib ketgan, lekin essesi kiritilganlar ham sanaladi: «varaqli 5/61» 61 dan oshmasin
    const left = (b: (typeof rows)[number]) => b.essays.filter((e) => !b.groupId || e.user.student?.groupId !== b.groupId).length;
    return rows.map((b) => ({ ...this.summary(b, b.essays), students: (b.group?._count.students ?? 0) + left(b) }));
  }

  async create(actorId: string, d: EssayBatchInput): Promise<{ id: string }> {
    const g = await this.prisma.group.findUnique({ where: { id: d.groupId }, select: { name: true } });
    if (!g) throw new NotFoundException("Guruh topilmadi");
    const b = await this.prisma.essayBatch.create({ data: { groupId: d.groupId, groupName: g.name, prompt: d.prompt, createdById: actorId } });
    await this.audit(actorId, "essay.batch.create", b.id, { groupId: d.groupId });
    return { id: b.id };
  }

  async detail(id: string): Promise<EssayBatchDetail> {
    const b = await this.prisma.essayBatch.findUnique({
      where: { id },
      include: { createdBy: { select: { firstName: true, lastName: true } }, essays: { select: essaySelect } },
    });
    if (!b) throw new NotFoundException("Guruh essesi topilmadi");
    const members = b.groupId ? await this.prisma.user.findMany({ where: { role: "STUDENT", student: { groupId: b.groupId } }, select: member }) : [];
    const memberIds = new Set(members.map((m) => m.id));
    // Guruhdan chiqib ketgan, lekin essesi kiritilganlar ham ro'yxatda qoladi
    const others = await this.prisma.user.findMany({
      where: { id: { in: b.essays.map((e) => e.userId).filter((u) => !memberIds.has(u)) } },
      select: member,
    });
    const byUser = new Map(b.essays.map((e) => [e.userId, e]));
    const rows: EssayBatchRow[] = [...members.map((u) => ({ u, left: false })), ...others.map((u) => ({ u, left: true }))]
      .map(({ u, left }) => {
        const e = byUser.get(u.id);
        return {
          userId: u.id,
          name: fullName(u),
          phone4: phone4(u.phone),
          left,
          telegram: u.telegramId !== null,
          essay: e
            ? {
                id: e.id,
                status: e.status,
                pages: e.imageUrls.length,
                ai: score(e, "AI"),
                teacher: score(e, "TEACHER"),
                error: e.status === "AI_FAILED" ? e.error : null,
              }
            : null,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name, "uz"));
    return { ...this.summary(b, b.essays), aiEnabled: this.entry.aiEnabled, rows };
  }

  /** Mavzu o'zgarsa, hali AI ham, ustoz ham ko'rmagan esselarning mavzusi ham yangilanadi (baho qaysi mavzu bo'yicha qo'yilgani saqlanadi) */
  async setPrompt(actorId: string, id: string, prompt: string) {
    const { count } = await this.prisma.essayBatch.updateMany({ where: { id }, data: { prompt } });
    if (!count) throw new NotFoundException("Guruh essesi topilmadi");
    await this.prisma.essay.updateMany({
      where: { batchId: id, status: { in: ["DRAFT", "AI_FAILED"] }, reviews: { none: { source: "TEACHER" } } },
      data: { prompt },
    });
    await this.audit(actorId, "essay.batch.prompt", id, {});
    return { ok: true };
  }

  /** O'quvchining varag'i: esse hali bo'lmasa shu yerda yaratiladi */
  async addPage(actorId: string, id: string, userId: string, body: unknown): Promise<EssayEntryDraft> {
    const b = await this.prisma.essayBatch.findUnique({ where: { id }, select: { prompt: true, groupId: true } });
    if (!b) throw new NotFoundException("Guruh essesi topilmadi");
    let e = await this.prisma.essay.findUnique({ where: { batchId_userId: { batchId: id, userId } }, select: { id: true } });
    if (!e) {
      const inGroup = b.groupId && (await this.prisma.studentProfile.count({ where: { userId, groupId: b.groupId } }));
      if (!inGroup) throw new NotFoundException("Oʻquvchi bu guruhda emas");
      try {
        e = await this.entry.create(actorId, { userId, prompt: b.prompt, batchId: id });
      } catch (err) {
        // Bir vaqtda ikki varaq yuklansa: ikkinchisi birinchisi yaratgan essega qo'shiladi
        if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002")) throw err;
        e = await this.prisma.essay.findUniqueOrThrow({ where: { batchId_userId: { batchId: id, userId } }, select: { id: true } });
      }
    }
    return this.entry.addPage(e.id, body);
  }

  /**
   * «AI'ga yuborish»: varag'i bor, hali hech kim baholamagan hamma esse. Ustoz baholaganini AI'ga esse ichidan alohida yuborsa bo'ladi.
   * Yuborilmay qolganlar sababi bilan sanaladi: ustoz «yuboriladigan esse yo'q» deb adashmasin
   */
  async check(actorId: string, id: string): Promise<EssayBatchCheckResult> {
    if (!this.entry.aiEnabled) throw new ConflictException("AI tekshiruvi hozircha oʻchirilgan");
    const essays = await this.prisma.essay.findMany({
      where: { batchId: id, imageUrls: { isEmpty: false }, status: { in: ["DRAFT", "AI_FAILED"] }, reviews: { none: { source: "TEACHER" } } },
      select: { id: true },
    });
    const res: EssayBatchCheckResult = { queued: 0, paused: 0, failed: 0 };
    for (const e of essays) {
      try {
        await this.entry.check(actorId, e.id, false);
        res.queued++;
      } catch (err) {
        // Kutilgan rad javoblari (hisob to'xtagan, shu orada o'zgargan, navbat ishlamadi): qolganlari yuborilaveradi
        if (!(err instanceof HttpException)) throw err;
        if (err.message === ESSAY_AI_PAUSED) res.paused++;
        else res.failed++;
      }
    }
    if (res.queued) await this.audit(actorId, "essay.batch.check", id, { count: res.queued });
    return res;
  }

  /**
   * «E'lon qilish»: o'quvchilar baholangan essesini ko'radi, har biriga bot xabari boradi. Bir marta bosiladi:
   * keyin baholangan esse xabari baholash paytida o'zi ketadi (essays.service review)
   */
  async publish(actorId: string, id: string): Promise<EssayBatchPublishResult> {
    const b = await this.prisma.essayBatch.findUnique({ where: { id }, select: { prompt: true } });
    if (!b) throw new NotFoundException("Guruh essesi topilmadi");
    // Bir vaqtda ikki marta bosilsa, xabar ikki marta ketmasin: faqat birinchisi o'zgartira oladi
    const { count } = await this.prisma.essayBatch.updateMany({ where: { id, publishedAt: null }, data: { publishedAt: new Date() } });
    if (!count) throw new ConflictException("Bu guruh essesi allaqachon eʼlon qilingan");
    const essays = await this.prisma.essay.findMany({
      where: { batchId: id, imageUrls: { isEmpty: false } },
      select: { id: true, user: { select: { telegramId: true, isBlocked: true } }, reviews: { where: { source: "TEACHER" }, select: { totalScore: true } } },
    });
    const res: EssayBatchPublishResult = { sent: 0, noBot: 0, ungraded: 0 };
    for (const e of essays) {
      const r = e.reviews[0];
      if (!r) res.ungraded++;
      else if (e.user.telegramId === null) res.noBot++;
      else if (!e.user.isBlocked) {
        await this.notify.sendApp(
          e.user.telegramId,
          `📝 <b>Essengiz tekshirildi</b>\n«${esc(b.prompt.slice(0, 80))}»\nBall: <b>${formatScore(r.totalScore)} / ${ESSAY_MAX_SCORE}</b>`,
          `/essays/${e.id}`,
          "Natijani koʻrish",
        );
        res.sent++;
      }
    }
    await this.voices.sendBatch(id);
    await this.audit(actorId, "essay.batch.publish", id, res);
    return res;
  }

  /** O'chirish: faqat hali varaq yuklanmagan bo'lsa (adashib ochilgani) */
  async remove(actorId: string, id: string) {
    // Korzinkadagi esse shu guruh essesiga bog'langan: o'chirilsa uni tiklab bo'lmay qoladi
    const trashed = await this.prisma.$queryRaw<{ n: number }[]>`
      SELECT count(*)::int AS n FROM "TrashItem" WHERE kind = 'ESSAY' AND payload->'Essay'->0->>'batchId' = ${id}`;
    if (trashed[0]?.n) throw new ConflictException("Bu guruh essesining esselari korzinkada: avval ularni tiklang yoki korzinkadan butunlay oʻchiring");
    // Tekshiruv va o'chirish bitta so'rovda: shu orada yuklangan varaq esse bilan birga o'chib ketmasin
    const { count } = await this.prisma.essayBatch.deleteMany({ where: { id, essays: { none: { imageUrls: { isEmpty: false } } } } });
    if (!count) {
      if (await this.prisma.essayBatch.count({ where: { id } })) throw new ConflictException("Varaq yuklangan guruh essesini oʻchirib boʻlmaydi");
      throw new NotFoundException("Guruh essesi topilmadi");
    }
    await this.audit(actorId, "essay.batch.delete", id, {});
    return { ok: true };
  }

  private summary(
    b: {
      id: string;
      groupName: string;
      prompt: string;
      createdAt: Date;
      publishedAt: Date | null;
      createdBy: { firstName: string; lastName: string | null } | null;
    },
    essays: BatchEssay[],
  ) {
    const withPages = essays.filter((e) => e.imageUrls.length);
    return {
      id: b.id,
      groupName: b.groupName,
      prompt: b.prompt,
      createdAt: b.createdAt.toISOString(),
      createdBy: b.createdBy ? fullName(b.createdBy) : null,
      withPages: withPages.length,
      aiChecked: withPages.filter((e) => score(e, "AI") !== null).length,
      teacherGraded: withPages.filter((e) => score(e, "TEACHER") !== null).length,
      publishedAt: b.publishedAt?.toISOString() ?? null,
    };
  }

  private audit(actorId: string, action: string, entityId: string, meta: object) {
    return this.prisma.auditLog.create({ data: { actorId, action, entity: "EssayBatch", entityId, meta } });
  }
}
