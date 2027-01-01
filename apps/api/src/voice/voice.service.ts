import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException, OnModuleDestroy } from "@nestjs/common";
import type { Prisma } from "@onatili/db";
import { STAFF_ROLES, type VoiceView } from "@onatili/shared";
import { Queue } from "bullmq";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { can, type JwtUser } from "../auth/decorators";
import { ENV, type Env } from "../config/env";
import { redisConnection } from "../media/queue";
import { PrismaService } from "../prisma/prisma.service";
import { VOICE_QUEUE, type VoiceJob } from "./queue";

/** Brauzer yozadigan formatlar: Chrome/Android — webm/opus, iPhone — mp4/aac. Fayl yuklansa — mp3, m4a, ogg, wav */
const EXT: Record<string, string> = {
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/aac": "aac",
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
};
const MIME: Record<string, string> = { m4a: "audio/mp4", ogg: "audio/ogg", webm: "audio/webm", mp3: "audio/mpeg", wav: "audio/wav", aac: "audio/aac" };

export const toVoiceView = (v: { id: string; status: VoiceView["status"]; durationSec: number | null } | null | undefined): VoiceView | null =>
  v ? { id: v.id, status: v.status, durationSec: v.durationSec } : null;

/**
 * Ustozning ovozli izohi: esse baholangandan keyin yoziladi. Asl yozuv saqlanadi, worker uni
 * OGG/Opus (Telegram ovozli xabari) va M4A (ilovada hamma telefonda ijro uchun) ga o'giradi va o'quvchiga yuboradi.
 */
@Injectable()
export class VoiceService implements OnModuleDestroy {
  private readonly root: string;
  private readonly queue: Queue<VoiceJob>;
  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) env: Env,
  ) {
    this.root = resolve(env.MEDIA_DIR);
    this.queue = new Queue<VoiceJob>(VOICE_QUEUE, {
      prefix: env.QUEUE_PREFIX,
      connection: redisConnection(env.REDIS_URL),
      defaultJobOptions: { attempts: 3, backoff: { type: "exponential", delay: 10_000 }, removeOnComplete: 500, removeOnFail: 500 },
    });
  }
  async onModuleDestroy() {
    await this.queue.close();
  }

  /** Erkin esse (ustoz yoki AI tekshiruvi): ustoz baholagandan keyin */
  async forEssay(actorId: string, essayId: string, body: unknown, contentType: string | undefined): Promise<VoiceView> {
    const e = await this.prisma.essay.findUnique({
      where: { id: essayId },
      select: { status: true, voice: true, _count: { select: { reviews: { where: { source: "TEACHER" } } } } },
    });
    if (!e) throw new NotFoundException("Esse topilmadi");
    // Ustoz bahosi bo'lsin: ustoz esse (REVIEWED) yoki ustoz ham baholagan AI esse
    if (e.status !== "REVIEWED" && !e._count.reviews) throw new ConflictException("Avval esseni baholang");
    return this.save(actorId, body, contentType, e.voice, { essayId });
  }

  /** Mock essesi: ustoz baholagandan keyin */
  async forAttempt(actorId: string, attemptId: string, questionId: string, body: unknown, contentType: string | undefined): Promise<VoiceView> {
    const a = await this.prisma.attemptAnswer.findUnique({
      where: { attemptId_questionId: { attemptId, questionId } },
      select: { points: true, question: { select: { type: true } } },
    });
    if (!a || a.question.type !== "ESSAY") throw new NotFoundException("Esse topilmadi");
    if (a.points === null) throw new ConflictException("Avval esseni baholang");
    const prev = await this.prisma.voiceNote.findUnique({ where: { attemptId_questionId: { attemptId, questionId } } });
    return this.save(actorId, body, contentType, prev, { attemptId, questionId });
  }

  /** Offline test essesi: ustoz ball qo'ygandan keyin. Yozma ish natijasi yuborilmagan bo'lsa o'quvchiga u bilan birga boradi */
  async forExternal(actorId: string, resultId: string, body: unknown, contentType: string | undefined): Promise<VoiceView> {
    const r = await this.prisma.externalResult.findUnique({ where: { id: resultId }, select: { essayScore: true, voice: true } });
    if (!r) throw new NotFoundException("Natija topilmadi");
    if (r.essayScore == null) throw new ConflictException("Avval esseni baholang");
    return this.save(actorId, body, contentType, r.voice, { externalResultId: resultId });
  }

  /** Umumiy natija yuborilganda: shu testning hali yuborilmagan ovozli izohlari o'quvchilarga jo'natiladi */
  sendPublished(testId: string) {
    return this.sendWaiting({ externalResult: { testId } });
  }

  /** Guruh essesi e'lon qilinganda: undagi yuborilmagan ovozli izohlar */
  sendBatch(batchId: string) {
    return this.sendWaiting({ essay: { batchId } });
  }

  private async sendWaiting(where: Prisma.VoiceNoteWhereInput) {
    const vs = await this.prisma.voiceNote.findMany({ where: { sentAt: null, status: { not: "FAILED" }, ...where }, select: { id: true } });
    // Birinchi ish (o'girish) jobId = id bilan tugagan: navbat uni takror deb tashlab yubormasin
    for (const v of vs) await this.queue.add("process", { voiceId: v.id }, { jobId: `${v.id}-pub-${Date.now()}` });
    return vs.length;
  }

  private async save(
    actorId: string,
    body: unknown,
    contentType: string | undefined,
    prev: { id: string; originalPath: string; oggPath: string | null; m4aPath: string | null } | null,
    target: { essayId?: string; attemptId?: string; questionId?: string; externalResultId?: string },
  ): Promise<VoiceView> {
    if (!Buffer.isBuffer(body) || body.length < 1000) throw new BadRequestException("Ovozli yozuv boʻsh yoki juda qisqa");
    const ext = EXT[(contentType ?? "").split(";")[0].trim().toLowerCase()];
    if (!ext) throw new BadRequestException("Faqat audio fayl (webm, ogg, m4a, mp3, wav)");
    // Qayta yozilsa: eskisi almashtiriladi. Fayllari diskda qoladi (hech narsa butunlay o'chmaydi), yo'li jurnalda
    if (prev) {
      await this.prisma.voiceNote.delete({ where: { id: prev.id } });
      const files = [prev.originalPath, prev.oggPath, prev.m4aPath].filter((p): p is string => !!p);
      await this.prisma.auditLog.create({ data: { actorId, action: "voice.replace", entity: "VoiceNote", entityId: prev.id, meta: { ...target, files } } });
    }
    const v = await this.prisma.voiceNote.create({ data: { ...target, originalPath: "", createdById: actorId } });
    const rel = `voice/${v.id}.orig.${ext}`;
    await mkdir(dirname(this.abs(rel)), { recursive: true });
    await writeFile(this.abs(rel), body);
    await this.prisma.voiceNote.update({ where: { id: v.id }, data: { originalPath: rel } });
    await this.queue.add("process", { voiceId: v.id }, { jobId: v.id });
    await this.prisma.auditLog.create({ data: { actorId, action: "voice.create", entity: "VoiceNote", entityId: v.id, meta: target } });
    return { id: v.id, status: "PROCESSING", durationSec: null };
  }

  /** Tinglash: esse egasi (o'quvchi) yoki «Esselar» ruxsati bor xodim (varaqlar bilan bir xil). Tayyor bo'lsa M4A, aks holda asl yozuv */
  async file(user: JwtUser, id: string): Promise<{ mime: string; data: Buffer }> {
    const v = await this.prisma.voiceNote.findUnique({
      where: { id },
      include: {
        essay: { select: { userId: true, batch: { select: { publishedAt: true } } } },
        externalResult: { select: { student: { select: { userId: true } }, test: { select: { essayPublishedAt: true } } } },
      },
    });
    if (!v) throw new NotFoundException("Ovozli izoh topilmadi");
    // Guruh essesi e'lon qilinmaguncha o'quvchiga yopiq
    let owner = v.essay && (!v.essay.batch || v.essay.batch.publishedAt) ? v.essay.userId : undefined;
    // Offline test: o'quvchi faqat yozma ish natijasi yuborilgach eshitadi
    if (v.externalResult?.test.essayPublishedAt) owner = v.externalResult.student?.userId;
    if (!owner && v.attemptId) owner = (await this.prisma.attempt.findUnique({ where: { id: v.attemptId }, select: { userId: true } }))?.userId;
    // Tasdiqlangan ota-ona ham farzandiga yozilgan izohni eshitadi
    const parent =
      owner && owner !== user.sub && user.role === "PARENT"
        ? await this.prisma.parentLink.count({ where: { parentId: user.sub, status: "APPROVED", student: { userId: owner } } })
        : 0;
    if (owner !== user.sub && !parent && !(STAFF_ROLES.includes(user.role) && can(user, "ESSAYS"))) throw new ForbiddenException("Ruxsat yoʻq");
    const rel = v.m4aPath ?? v.originalPath;
    const data = await readFile(this.abs(rel)).catch(() => null);
    if (!data) throw new NotFoundException("Fayl topilmadi");
    return { mime: MIME[rel.split(".").pop() ?? ""] ?? "application/octet-stream", data };
  }

  private abs(rel: string) {
    const p = resolve(join(this.root, rel));
    if (!p.startsWith(join(this.root, "voice") + "/")) throw new Error("bad voice path");
    return p;
  }
}
