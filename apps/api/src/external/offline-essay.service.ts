import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import {
  OFFLINE_ESSAY_MAX_PAGES,
  type OfflineEssayDetail,
  type OfflineEssayRow,
  type OfflineEssayStatus,
  type OfflineEssayTest,
  type OfflineEssayTestDetail,
} from "@onatili/shared";
import { type ExternalEssay, Prisma } from "@onatili/db";
import { join, resolve } from "node:path";
import { sniffImage } from "../billing/billing.service";
import { ENV, type Env } from "../config/env";
import type { JwtUser } from "../auth/decorators";
import { visibleStudent } from "../parents/child-access";
import { pageName } from "../media/page-name";
import { PrismaService } from "../prisma/prisma.service";
import { toVoiceView } from "../voice/voice.service";
import { OfflineEssayAiService } from "./offline-essay-ai.service";
import { offlineAiView, teacherReviewView } from "./offline-essay-runner";
import { savePage, readPage } from "../media/page-image";

const MIME = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" } as const;
const fullName = (u: { firstName: string; lastName: string | null }) => [u.firstName, u.lastName].filter(Boolean).join(" ");

/**
 * Offline testning qog'ozdagi essesi: ustoz suratga oladi, AI o'qib taxminiy baho beradi.
 * Yakuniy ball faqat ustoz baholaganda natijaga yoziladi (OfflineEssayReviewService.confirm).
 */
@Injectable()
export class OfflineEssayService {
  private readonly media: string;
  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: OfflineEssayAiService,
    @Inject(ENV) env: Env,
  ) {
    this.media = resolve(env.MEDIA_DIR);
  }

  /** Faqat MEDIA_DIR/essays/external ichidagi yo'l */
  private abs(rel: string) {
    const p = resolve(join(this.media, rel));
    if (!p.startsWith(join(this.media, "essays", "external") + "/")) throw new Error("bad offline essay path");
    return p;
  }

  /** Esse qo'shsa bo'ladigan testlar: Milliy shkaladagi (test qismi T-ball bilan) */
  async tests(): Promise<OfflineEssayTest[]> {
    const tests = await this.prisma.externalTest.findMany({
      where: { results: { some: { testScore: { not: null } } } },
      orderBy: [{ takenAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
      select: {
        id: true,
        title: true,
        takenAt: true,
        results: { where: { testScore: { not: null } }, select: { essayScore: true, essay: { select: { status: true, imageUrls: true } } } },
      },
    });
    return tests.map((t) => ({
      id: t.id,
      title: t.title,
      takenAt: t.takenAt?.toISOString() ?? null,
      total: t.results.length,
      withPages: t.results.filter((r) => r.essay?.imageUrls.length).length,
      aiChecked: t.results.filter((r) => r.essay?.status === "CHECKED").length,
      confirmed: t.results.filter((r) => r.essayScore != null).length,
    }));
  }

  async testDetail(testId: string): Promise<OfflineEssayTestDetail> {
    const t = await this.prisma.externalTest.findUnique({
      where: { id: testId },
      select: {
        id: true,
        title: true,
        essayPrompt: true,
        essayAi: true,
        results: {
          where: { testScore: { not: null } },
          orderBy: { name: "asc" },
          select: {
            id: true,
            name: true,
            essayScore: true,
            student: { select: { id: true, user: { select: { firstName: true, lastName: true } } } },
            essay: { select: { status: true, imageUrls: true, ai: true, error: true, updatedAt: true } },
          },
        },
      },
    });
    if (!t) throw new NotFoundException("Test topilmadi");
    const rows: OfflineEssayRow[] = t.results.map((r) => ({
      resultId: r.id,
      name: r.name,
      student: r.student ? { id: r.student.id, name: fullName(r.student.user) } : null,
      status: (r.essay?.status ?? "NONE") as OfflineEssayStatus,
      pages: r.essay?.imageUrls.length ?? 0,
      aiTotal: r.essay?.status === "CHECKED" ? (offlineAiView(r.essay.ai)?.total ?? null) : null,
      essayScore: r.essayScore,
      error: r.essay?.error ?? null,
    }));
    return { id: t.id, title: t.title, essayPrompt: t.essayPrompt, essayAi: t.essayAi, aiEnabled: this.ai.aiEnabled, rows };
  }

  private async result(resultId: string) {
    const r = await this.prisma.externalResult.findUnique({
      where: { id: resultId },
      select: {
        id: true,
        testId: true,
        name: true,
        testScore: true,
        essayScore: true,
        voice: true,
        test: { select: { essayPublishedAt: true } },
        essay: { include: { reviewedBy: { select: { firstName: true, lastName: true } } } },
      },
    });
    if (!r) throw new NotFoundException("Natija topilmadi");
    if (r.testScore == null) throw new BadRequestException("Bu test Milliy sertifikat shkalasida emas: esse qoʻshib boʻlmaydi");
    return r;
  }

  /** Varaq qo'shish yoki olib tashlash avvalgi AI bahosini eskirtiradi: qayta tekshirish kerak bo'ladi */
  // Ustoz bahosi va tuzatilgan matn ham: ular eski varaqlarga tegishli, AI bilan solishtiruvga o'tmasin (natijadagi ball qoladi)
  private static readonly RESET = {
    status: "DRAFT" as const,
    text: null,
    ai: Prisma.DbNull,
    error: null,
    aiError: null,
    prompt: null,
    transcript: null,
    review: Prisma.DbNull,
    reviewedById: null,
    reviewedAt: null,
  };

  async addPage(actorId: string, resultId: string, body: unknown): Promise<OfflineEssayDetail> {
    if (!Buffer.isBuffer(body) || !body.length) throw new BadRequestException("Rasm yuboring");
    const ext = sniffImage(body);
    if (!ext) throw new BadRequestException("Faqat rasm (JPG, PNG, WEBP) qabul qilinadi");
    const r = await this.result(resultId);
    if (r.essay?.status === "CHECKING") throw new ConflictException("AI tekshirayotganda varaq qoʻshib boʻlmaydi");
    if ((r.essay?.imageUrls.length ?? 0) >= OFFLINE_ESSAY_MAX_PAGES) throw new ConflictException(`Koʻpi bilan ${OFFLINE_ESSAY_MAX_PAGES} ta varaq`);
    const base = `essays/external/${r.testId}/${r.id}/${pageName()}`;
    const rel = `${base}.${await savePage(this.abs(base), body, ext)}`;
    await this.prisma.externalEssay.upsert({
      where: { resultId },
      create: { resultId, imageUrls: [rel] },
      update: { ...OfflineEssayService.RESET, imageUrls: { push: rel } },
    });
    if (r.essay?.review) await this.keepOld(actorId, r.essay, "external.essay.page.add", rel);
    return this.detail(resultId);
  }

  async removePage(actorId: string, resultId: string, n: number): Promise<OfflineEssayDetail> {
    const r = await this.result(resultId);
    const rel = r.essay?.imageUrls[n];
    if (!r.essay || !rel) throw new NotFoundException("Varaq topilmadi");
    if (r.essay.status === "CHECKING") throw new ConflictException("AI tekshirayotganda varaqni oʻchirib boʻlmaydi");
    await this.prisma.externalEssay.update({
      where: { resultId },
      data: { ...OfflineEssayService.RESET, imageUrls: r.essay.imageUrls.filter((_, i) => i !== n) },
    });
    await this.keepOld(actorId, r.essay, "external.essay.page.delete", rel);
    return this.detail(resultId);
  }

  /** Varaq fayli o'chmaydi, ustozning eski bandlari, izohlari va tuzatgan matni ham jurnalda qoladi: izsiz yo'qolmasin */
  private async keepOld(actorId: string, e: ExternalEssay, action: string, file: string) {
    const prev = e.review && { review: e.review, transcript: e.transcript, by: e.reviewedById, at: e.reviewedAt?.toISOString() ?? null };
    await this.prisma.auditLog.create({ data: { actorId, action, entity: "ExternalEssay", entityId: e.id, meta: { resultId: e.resultId, file, prev } } });
  }

  async page(resultId: string, n: number, full = false) {
    const e = await this.prisma.externalEssay.findUnique({ where: { resultId }, select: { imageUrls: true } });
    const rel = e?.imageUrls[n];
    const p = rel ? await readPage(this.abs(rel), full) : null;
    if (!p) throw new NotFoundException("Varaq topilmadi");
    return { mime: p.webp ? MIME.webp : MIME[sniffImage(p.data) ?? "jpg"], data: p.data };
  }

  /** O'quvchi o'z esse varag'ini: faqat o'zining va e'lon qilingan testdagi natija */
  async myPage(user: JwtUser, resultId: string, n: number, full = false) {
    const own = await this.prisma.externalResult.count({ where: { id: resultId, student: visibleStudent(user), test: { publishedAt: { not: null } } } });
    if (!own) throw new NotFoundException("Varaq topilmadi");
    return this.page(resultId, n, full);
  }

  async detail(resultId: string): Promise<OfflineEssayDetail> {
    const r = await this.result(resultId);
    const e = r.essay;
    return {
      resultId: r.id,
      testId: r.testId,
      name: r.name,
      status: (e?.status ?? "NONE") as OfflineEssayStatus,
      pages: e?.imageUrls.length ?? 0,
      text: e?.text ?? null,
      prompt: e?.prompt ?? null,
      ai: e?.status === "CHECKED" ? offlineAiView(e.ai) : null,
      error: e?.error ?? null,
      essayScore: r.essayScore,
      transcript: e?.transcript ?? null,
      review: e ? teacherReviewView(e) : null,
      voice: toVoiceView(r.voice),
      published: !!r.test.essayPublishedAt,
    };
  }
}
