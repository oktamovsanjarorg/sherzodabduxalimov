import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException, OnModuleDestroy, ServiceUnavailableException } from "@nestjs/common";
import type { OfflineEssaySettingsInput } from "@onatili/shared";
import { Prisma } from "@onatili/db";
import { Queue } from "bullmq";
import { essayAi } from "../ai/essay/setup";
import { type AnyEssayAiJob, createEssayAiQueue } from "../ai/queue";
import { ENV, type Env } from "../config/env";
import { PrismaService } from "../prisma/prisma.service";

/** AI tekshirmoqda holatida shundan ko'p turib qolsa (vazifa yo'qolgan), qayta yuborish mumkin */
const STUCK_MS = 20 * 60_000;
/** Varoq yuklangach AI shuncha kutadi: ustoz shu o'quvchining keyingi varog'ini ham yuklab ulgursin */
export const AUTO_DELAY_MS = 60_000;

/**
 * Offline test essesini AI'ga yuborish: ustoz tanlovi («AI ham baholasin»), qo'lda yuborish va
 * varoq yuklangach o'zi yuborish. AI bahosi taxminiy: natijaga faqat ustoz bahosi yoziladi.
 */
@Injectable()
export class OfflineEssayAiService implements OnModuleDestroy {
  private readonly queue: Queue<AnyEssayAiJob>;
  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
  ) {
    this.queue = createEssayAiQueue(env.REDIS_URL, env.QUEUE_PREFIX);
  }
  async onModuleDestroy() {
    await this.queue.close();
  }

  /** Qo'lyozmani o'qiy oladigan AI sozlanganmi */
  get aiEnabled() {
    return !!essayAi(this.env)?.read;
  }

  /** Mavzu va «AI ham baholasin». Yoqilgan va mavzu bor bo'lsa, oldin yuklangan varoqlar ham darhol AI'ga ketadi */
  async settings(actorId: string, testId: string, d: OfflineEssaySettingsInput) {
    const { count } = await this.prisma.externalTest.updateMany({ where: { id: testId }, data: { essayPrompt: d.prompt, essayAi: d.ai } });
    if (!count) throw new NotFoundException("Test topilmadi");
    await this.audit(actorId, "external.essay.settings", testId, { ai: d.ai, prompt: !!d.prompt });
    const queued = d.ai && d.prompt && this.aiEnabled ? await this.enqueue(actorId, testId, []) : 0;
    return { queued };
  }

  /**
   * Qo'lda yuborish. resultIds bo'sh: varog'i bor, hali tekshirilmagan (yoki xato bergan) hammasi.
   * Tanlanganlar berilsa, avval tekshirilgani ham qayta tekshiriladi.
   */
  async check(actorId: string, testId: string, resultIds: string[]) {
    if (!this.aiEnabled) throw new ConflictException("AI tekshiruvi hozircha o'chirilgan");
    const t = await this.prisma.externalTest.findUnique({ where: { id: testId }, select: { essayPrompt: true, essayAi: true } });
    if (!t) throw new NotFoundException("Test topilmadi");
    if (!t.essayAi) throw new BadRequestException("Bu testda AI baholashi o'chirilgan: «AI ham baholasin»ni yoqing");
    if (!t.essayPrompt) throw new BadRequestException("Avval esse mavzusini (vaziyat matnini) yozing");
    return { queued: await this.enqueue(actorId, testId, resultIds) };
  }

  /** Varoq qo'shildi yoki o'chirildi: AI yoqilgan bo'lsa, bir daqiqadan keyin o'zi tekshiriladi (ishchi esseni o'zi band qiladi) */
  async scheduleAuto(resultId: string) {
    if (!this.aiEnabled) return;
    const e = await this.prisma.externalEssay.findUnique({
      where: { resultId },
      select: { id: true, imageUrls: true, result: { select: { test: { select: { essayAi: true, essayPrompt: true } } } } },
    });
    if (!e?.imageUrls.length || !e.result.test.essayAi || !e.result.test.essayPrompt) return;
    // Navbat ishlamasa ham varoq saqlangan: ustoz «AI'ga yuborish» bilan yuboradi
    await this.queue
      .add("external", { externalEssayId: e.id, auto: true }, { jobId: `ext-auto-${e.id}-${Date.now()}`, delay: AUTO_DELAY_MS })
      .catch((err: Error) => console.error(`[offline-essay] ${e.id} navbatga qo'yilmadi:`, err.message));
  }

  private async enqueue(actorId: string, testId: string, resultIds: string[]) {
    const t = await this.prisma.externalTest.findUniqueOrThrow({ where: { id: testId }, select: { essayPrompt: true } });
    const stuck = new Date(Date.now() - STUCK_MS);
    const essays = await this.prisma.externalEssay.findMany({
      where: {
        result: { testId, testScore: { not: null } },
        imageUrls: { isEmpty: false },
        ...(resultIds.length
          ? { resultId: { in: resultIds }, OR: [{ status: { not: "CHECKING" } }, { updatedAt: { lt: stuck } }] }
          : { OR: [{ status: { in: ["DRAFT", "FAILED"] } }, { status: "CHECKING", updatedAt: { lt: stuck } }] }),
      },
      select: { id: true },
    });
    if (!essays.length) return 0;
    const ids = essays.map((e) => e.id);
    await this.prisma.externalEssay.updateMany({
      where: { id: { in: ids } },
      data: { status: "CHECKING", prompt: t.essayPrompt, ai: Prisma.DbNull, error: null, aiError: null },
    });
    try {
      await this.queue.addBulk(ids.map((id) => ({ name: "external", data: { externalEssayId: id }, opts: { jobId: `ext-${id}-${Date.now()}` } })));
    } catch {
      await this.prisma.externalEssay.updateMany({
        where: { id: { in: ids }, status: "CHECKING" },
        data: { status: "FAILED", error: "Hozir tekshiruvga yuborib bo'lmadi. Birozdan keyin qayta urinib ko'ring." },
      });
      throw new ServiceUnavailableException("Hozir AI tekshiruviga yuborib bo'lmadi, birozdan keyin qayta urinib ko'ring");
    }
    await this.audit(actorId, "external.essay.ai", testId, { count: ids.length });
    return ids.length;
  }

  private audit(actorId: string, action: string, entityId: string, meta: object) {
    return this.prisma.auditLog.create({ data: { actorId, action, entity: "ExternalTest", entityId, meta } });
  }
}
