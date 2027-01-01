import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  OnModuleDestroy,
  ServiceUnavailableException,
} from "@nestjs/common";
import { Prisma } from "@onatili/db";
import {
  ESSAY_AI_PAUSED,
  ESSAY_CANCELLED,
  AI_ESSAY_DAILY_LIMIT,
  GROUP_AI_ESSAY_DAILY_LIMIT,
  ESSAY_MAX_SCORE,
  ESSAY_SPECIAL,
  countMarks,
  essayBands,
  type EssayAnnotations,
  rubricScore,
  type EssaySpecialKey,
  MAX_ESSAY_PAGES,
  STAFF_ROLES,
  type AdminHwEssay,
  type CreateEssayInput,
  type EssayConfig,
  type EssayReviewView,
  type MyEssayDetail,
  type MyEssaySummary,
  type TeacherEssayReviewInput,
  formatScore,
  NO_ESSAY_ERROR,
} from "@onatili/shared";
import { Queue } from "bullmq";
import { join, resolve } from "node:path";
import { essayAi } from "../ai/essay/setup";
import { type AnyEssayAiJob, createEssayAiQueue } from "../ai/queue";
import { awaitsRequeue } from "./ai-pause";
import { essayTopics } from "./essay-topics";
import { BillingService, sniffImage } from "../billing/billing.service";
import { AccessService } from "../access/access.service";
import { can, type JwtUser } from "../auth/decorators";
import { ENV, type Env } from "../config/env";
import { writeTeacherReview } from "./teacher-review-write";
import { visibleToStudent } from "./visibility";
import { NotifyService } from "../notify/notify.service";
import { esc } from "../notify/telegram";
import { pageName } from "../media/page-name";
import { PrismaService } from "../prisma/prisma.service";
import { toVoiceView } from "../voice/voice.service";
import { savePage, readPage } from "../media/page-image";
import { TrashService } from "../trash/trash.service";

const ESSAY_KEY = "essay";
const MIME = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" } as const;
const fullName = (u: { firstName: string; lastName: string | null }) => [u.firstName, u.lastName].filter(Boolean).join(" ");
/** Toshkent vaqti bo'yicha bugun boshlangan payt (UTC) */
const tashkentDayStart = (now = new Date()) => new Date(new Date(now.getTime() + 5 * 3600_000).toISOString().slice(0, 10) + "T00:00:00+05:00");

/** Ustoz kiritgan esse o'quvchiga ustoz baholagandan keyingina ko'rinadi: AI bahosi yakuniy emas */

const reviewInclude = { reviews: { orderBy: { createdAt: "asc" as const }, include: { reviewer: { select: { firstName: true, lastName: true } } } } };
type EssayWithReviews = Prisma.EssayGetPayload<{ include: typeof reviewInclude }>;

export function toReviewView(r: EssayWithReviews["reviews"][number]): EssayReviewView {
  return {
    source: r.source,
    reviewer: r.reviewer ? fullName(r.reviewer) : null,
    criteria: r.criteria as EssayReviewView["criteria"],
    totalScore: r.totalScore,
    maxScore: ESSAY_MAX_SCORE,
    feedback: r.feedback,
    mistakes: (r.mistakes ?? []) as EssayReviewView["mistakes"],
    special: r.special && r.special in ESSAY_SPECIAL ? { key: r.special, label: ESSAY_SPECIAL[r.special as EssaySpecialKey].label } : null,
    annotations: (r.annotations as EssayAnnotations | null) ?? null,
    tips: (r.tips as EssayReviewView["tips"]) ?? [],
    createdAt: r.createdAt.toISOString(),
  };
}

const adminInclude = {
  ...reviewInclude,
  voice: true,
  user: { select: { id: true, firstName: true, lastName: true, username: true, phone: true } },
  enteredBy: { select: { firstName: true, lastName: true } },
} satisfies Prisma.EssayInclude;

function toAdminEssay(e: Prisma.EssayGetPayload<{ include: typeof adminInclude }>): AdminHwEssay {
  return {
    id: e.id,
    student: { id: e.user.id, name: fullName(e.user), username: e.user.username, phone: e.user.phone },
    mode: e.mode,
    prompt: e.prompt,
    text: e.text,
    pages: e.imageUrls.length,
    status: e.status,
    // Xodimga texnik sabab ham ko'rinadi (o'quvchiga emas)
    error: e.error ?? (e.status === "AI_FAILED" ? e.aiError : null),
    createdAt: e.createdAt.toISOString(),
    reviews: e.reviews.map(toReviewView),
    voice: toVoiceView(e.voice),
    annotations: (e.annotations as EssayAnnotations | null) ?? null,
    enteredBy: e.enteredBy ? fullName(e.enteredBy) : null,
  };
}

/**
 * Erkin esse: AI (bepul, matn, kuniga 2 ta) yoki ustoz (pullik, qo'lyozma rasmlari).
 * Ustoz tekshiruvi to'lovi mavjud chek oqimi orqali o'tadi (Payment.essayId).
 */
@Injectable()
export class EssaysService implements OnModuleDestroy {
  private readonly mediaRoot: string;
  private readonly queue: Queue<AnyEssayAiJob>;
  constructor(
    private readonly prisma: PrismaService,
    private readonly notify: NotifyService,
    private readonly billing: BillingService,
    private readonly access: AccessService,
    @Inject(ENV) private readonly env: Env,
    private readonly trash: TrashService,
  ) {
    this.mediaRoot = resolve(env.MEDIA_DIR);
    this.queue = createEssayAiQueue(env.REDIS_URL, env.QUEUE_PREFIX);
  }
  async onModuleDestroy() {
    await this.queue.close();
  }

  private get aiEnabled() {
    return !!essayAi(this.env);
  }
  private get aiPhotoEnabled() {
    return !!essayAi(this.env)?.read;
  }

  // ---------------- Sozlama: ustoz tekshiruvi narxi ----------------

  async teacherPrice(): Promise<number | null> {
    const row = await this.prisma.appSetting.findUnique({ where: { key: ESSAY_KEY } });
    const p = (row?.value as { priceUzs?: number } | undefined)?.priceUzs;
    return p && p > 0 ? p : null;
  }

  async setTeacherPrice(actorId: string, priceUzs: number | null) {
    const value = { priceUzs };
    await this.prisma.appSetting.upsert({ where: { key: ESSAY_KEY }, create: { key: ESSAY_KEY, value }, update: { value } });
    await this.prisma.auditLog.create({ data: { actorId, action: "essay.price", entity: "AppSetting", entityId: ESSAY_KEY, meta: value } });
    return { priceUzs };
  }

  // ---------------- O'quvchi ----------------

  private aiUsedToday(userId: string) {
    // Qoralama va muvaffaqiyatsiz tekshiruvlar hisoblanmaydi
    // Ustoz kiritgan esselar o'quvchining limitiga kirmaydi
    return this.prisma.essay.count({
      where: { userId, mode: "AI", enteredById: null, status: { notIn: ["AI_FAILED", "DRAFT"] }, createdAt: { gte: tashkentDayStart() } },
    });
  }

  /**
   * AI esse qoidasi: to'liq ochiq — kuniga AI_ESSAY_DAILY_LIMIT; guruhdagi, lekin to'lovi kechikkan — kuniga 1 ta
   * (umrbod sinovsiz); qolgan cheklanganlar (online, guruhsiz) — bir martalik sinov
   */
  private async aiPolicy(userId: string): Promise<{ limit: number; trial: boolean }> {
    if (!(await this.access.trialState(userId)).limited) return { limit: AI_ESSAY_DAILY_LIMIT, trial: false };
    if (await this.access.inOpenGroup(userId)) return { limit: GROUP_AI_ESSAY_DAILY_LIMIT, trial: false };
    return { limit: AI_ESSAY_DAILY_LIMIT, trial: true };
  }

  /** Bir martalik sinov ishlatilganmi. Yagona urinishda varaqdan matn topilmagan boʻlsa, hisoblanmaydi: qayta suratga olish mumkin */
  private async trialSpent(userId: string): Promise<boolean> {
    const used = await this.prisma.trialUse.findUnique({ where: { userId_kind: { userId, kind: "ESSAY" } }, select: { kind: true } });
    if (!used) return false;
    const own = { userId, mode: "AI" as const, enteredById: null };
    const [all, unread] = await Promise.all([
      this.prisma.essay.count({ where: own }),
      this.prisma.essay.count({ where: { ...own, status: "AI_FAILED", error: NO_ESSAY_ERROR } }),
    ]);
    return all === 0 || all > unread;
  }

  /** Faqat AI: pullik ustoz tekshiruvi sinovga bog'liq emas */
  private async useEssayTrial(userId: string) {
    if (!(await this.trialSpent(userId))) await this.prisma.trialUse.deleteMany({ where: { userId, kind: "ESSAY" } });
    await this.access.useTrial(userId, "ESSAY");
  }

  async config(userId: string): Promise<EssayConfig> {
    const [used, price, card, me, policy, spent] = await Promise.all([
      this.aiUsedToday(userId),
      this.teacherPrice(),
      this.billing.card(),
      this.prisma.user.findUnique({ where: { id: userId }, select: { role: true } }),
      this.aiPolicy(userId),
      this.trialSpent(userId),
    ]);
    const staff = !!me && STAFF_ROLES.includes(me.role);
    return {
      aiEnabled: this.aiEnabled,
      aiPhotoEnabled: this.aiPhotoEnabled,
      aiDailyLimit: policy.limit,
      aiUsedToday: used,
      teacherPriceUzs: price && card ? price : null,
      card,
      staffPreview: staff,
      aiTrialUsed: policy.trial && spent,
    };
  }

  topics(userId: string) {
    return essayTopics(this.prisma, userId);
  }

  async list(userId: string): Promise<MyEssaySummary[]> {
    const rows = await this.prisma.essay.findMany({ where: { userId, ...visibleToStudent }, orderBy: { createdAt: "desc" }, take: 50, include: reviewInclude });
    return rows.map((e) => this.summary(e));
  }

  async create(userId: string, d: CreateEssayInput): Promise<MyEssayDetail> {
    if (d.mode === "AI") {
      if (!this.aiEnabled) throw new ConflictException("AI tekshiruvi hozircha oʻchirilgan");
      const policy = await this.aiPolicy(userId);
      await this.assertAiLimit(userId, policy.limit);
      if (!d.text && !this.aiPhotoEnabled) throw new ConflictException("AI hozircha faqat yozilgan matnni tekshira oladi");
      if (!d.text) await this.assertFewDrafts(userId);
      if (policy.trial) await this.useEssayTrial(userId);
      if (!d.text) {
        // Qo'lyozma: avval varaq rasmlari yuklanadi, keyin "finish"
        const e = await this.prisma.essay.create({ data: { userId, mode: "AI", prompt: d.prompt, status: "DRAFT" } });
        return this.detail(userId, e.id);
      }
      const e = await this.prisma.essay.create({ data: { userId, mode: "AI", prompt: d.prompt, text: d.text, status: "AI_CHECKING" } });
      await this.enqueue(e.id);
      return this.detail(userId, e.id);
    }
    const price = await this.teacherPrice();
    const author = await this.prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
    const staff = !!author && STAFF_ROLES.includes(author.role);
    if (!staff && (!price || !(await this.billing.card()))) throw new ConflictException("Ustoz tekshiruvi hali yoqilmagan");
    await this.assertFewDrafts(userId);
    const e = await this.prisma.essay.create({ data: { userId, mode: "TEACHER", prompt: d.prompt, text: d.text, priceUzs: price, status: "DRAFT" } });
    return this.detail(userId, e.id);
  }

  async addPage(userId: string, id: string, body: unknown): Promise<MyEssayDetail> {
    if (!Buffer.isBuffer(body) || !body.length) throw new BadRequestException("Rasm yuboring");
    const ext = sniffImage(body);
    if (!ext) throw new BadRequestException("Faqat rasm (JPG, PNG, WEBP) qabul qilinadi");
    const e = await this.own(userId, id);
    if (e.status !== "DRAFT" || (e.mode === "AI" && e.text)) throw new ConflictException("Bu essega rasm qoʻshib boʻlmaydi");
    if (e.imageUrls.length >= MAX_ESSAY_PAGES) throw new ConflictException(`Koʻpi bilan ${MAX_ESSAY_PAGES} ta varaq`);
    const base = `essays/${id}/${pageName()}`;
    const rel = `${base}.${await savePage(this.abs(base), body, ext)}`;
    // Bir vaqtda ikki rasm kelsa ham ikkalasi saqlanadi (push)
    await this.prisma.essay.update({ where: { id }, data: { imageUrls: { push: rel } } });
    return this.detail(userId, id);
  }

  async removePage(userId: string, id: string, n: number): Promise<MyEssayDetail> {
    const e = await this.own(userId, id);
    if (e.status !== "DRAFT") throw new ConflictException("Yuborilgan essedan rasm oʻchirib boʻlmaydi");
    const rel = e.imageUrls[n];
    if (!rel) throw new NotFoundException("Varaq topilmadi");
    // Shartli yangilash: shu orada boshqa rasm qo'shilgan bo'lsa, u yo'qolib ketmasin
    const { count } = await this.prisma.essay.updateMany({
      where: { id, status: "DRAFT", imageUrls: { equals: e.imageUrls } },
      data: { imageUrls: e.imageUrls.filter((_, i) => i !== n) },
    });
    if (!count) throw new ConflictException("Rasmlar oʻzgardi, sahifani yangilab qayta urinib koʻring");
    // Fayl diskda qoladi (hech narsa butunlay o'chmaydi): qaysi varaq olib tashlangani jurnalda
    await this.prisma.auditLog.create({ data: { actorId: userId, action: "essay.page-remove", entity: "Essay", entityId: id, meta: { file: rel } } });
    return this.detail(userId, id);
  }

  /** Rasmlar yuklandi: AI bo'lsa tekshiruvga, ustoz bo'lsa to'lovga */
  async finish(userId: string, id: string): Promise<MyEssayDetail> {
    const e = await this.own(userId, id);
    if (e.status !== "DRAFT") throw new ConflictException("Esse allaqachon yuborilgan");
    if (!e.imageUrls.length) throw new BadRequestException("Kamida bitta varaq rasmini yuklang");
    if (e.mode === "AI") {
      if (!this.aiPhotoEnabled) throw new ConflictException("AI hozircha qoʻlyozmani oʻqiy olmaydi");
      await this.assertAiLimit(userId, (await this.aiPolicy(userId)).limit);
      // Limit bugun yuborilganlar bo'yicha: qoralama yaratilgan kun emas
      await this.prisma.essay.update({ where: { id }, data: { status: "AI_CHECKING", createdAt: new Date() } });
      await this.enqueue(id);
      return this.detail(userId, id);
    }
    // Xodim sinab ko'rayotgan bo'lsa: to'lovsiz, to'g'ridan-to'g'ri ustoz navbatiga
    const author = await this.prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
    const staff = !!author && STAFF_ROLES.includes(author.role);
    await this.prisma.essay.update({ where: { id }, data: { status: staff ? "SUBMITTED" : "AWAITING_PAYMENT" } });
    return this.detail(userId, id);
  }

  private async assertAiLimit(userId: string, limit: number) {
    if ((await this.aiUsedToday(userId)) >= limit)
      throw new ConflictException(`Bugungi bepul AI tekshiruvlar tugadi (kuniga ${limit} ta). Ertaga yana urinib koʻring yoki ustozga yuboring.`);
  }

  /** Tugallanmagan qoralamalar to'planib qolmasin */
  private async assertFewDrafts(userId: string) {
    if ((await this.prisma.essay.count({ where: { userId, status: "DRAFT" } })) >= 3)
      throw new ConflictException("Avval tugallanmagan esselaringizni yuboring yoki oʻchiring");
  }

  async retry(userId: string, id: string): Promise<MyEssayDetail> {
    const e = await this.own(userId, id);
    // AI_CHECKING'da 20 daqiqadan ko'p turib qolgan bo'lsa ham (vazifa yo'qolgan) qayta yuborish mumkin
    const stuck = e.status === "AI_CHECKING" && Date.now() - e.updatedAt.getTime() > 20 * 60_000;
    if (e.status !== "AI_FAILED" && !stuck) throw new ConflictException("Qayta tekshirish kerak emas");
    // AI hisobi to'xtagan: hisob tiklangach o'zi tekshiriladi (ai-pause.ts)
    if (e.status === "AI_FAILED" && awaitsRequeue(e)) throw new ConflictException(ESSAY_AI_PAUSED);
    if (!this.aiEnabled || (!e.text && !this.aiPhotoEnabled)) throw new ConflictException("AI tekshiruvi hozircha oʻchirilgan");
    // Qayta urinish ham kunlik limitga kiradi: aks holda eski muvaffaqiyatsiz esselar orqali limit chetlab o'tiladi
    if (e.status === "AI_FAILED") await this.assertAiLimit(userId, (await this.aiPolicy(userId)).limit);
    await this.prisma.essay.update({ where: { id }, data: { status: "AI_CHECKING", error: null, createdAt: new Date() } });
    await this.enqueue(id, `${id}-${Date.now()}`);
    return this.detail(userId, id);
  }

  /** AI tekshiruvini bekor qilish. Ishlayotgan vazifa natijasi yozilmaydi: ai-runner holatni AI_CHECKING deb tekshiradi */
  async cancel(userId: string, id: string): Promise<MyEssayDetail> {
    await this.own(userId, id);
    const { count } = await this.prisma.essay.updateMany({
      where: { id, userId, status: "AI_CHECKING" },
      data: { status: "AI_FAILED", error: ESSAY_CANCELLED },
    });
    if (!count) throw new ConflictException("Bu tekshiruvni bekor qilib boʻlmaydi");
    await this.queue.remove(id).catch(() => 0);
    return this.detail(userId, id);
  }

  /** Navbatga qo'yib bo'lmasa (Redis uzilgan), esse "AI tekshirmoqda"da qotib qolmasin: qayta urinish mumkin bo'lsin */
  async enqueue(essayId: string, jobId = essayId) {
    try {
      await this.queue.add("grade", { essayId }, { jobId });
    } catch {
      await this.prisma.essay.updateMany({
        where: { id: essayId, status: "AI_CHECKING" },
        data: { status: "AI_FAILED", error: "Hozir tekshiruvga yuborib boʻlmadi. Birozdan keyin «Qayta urinish»ni bosing." },
      });
      throw new ServiceUnavailableException("Hozir AI tekshiruviga yuborib boʻlmadi, birozdan keyin qayta urinib koʻring");
    }
  }

  async remove(userId: string, id: string) {
    const e = await this.own(userId, id);
    const pending = await this.prisma.payment.count({ where: { essayId: id, status: { in: ["PENDING", "APPROVED"] } } });
    if (!["DRAFT", "AWAITING_PAYMENT", "AI_FAILED"].includes(e.status) || pending) throw new ConflictException("Bu esseni oʻchirib boʻlmaydi");
    // Korzinkaga: matni, varaqlari va ovozi bilan saqlanadi, ustoz istalgan payt tiklaydi
    const u = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { firstName: true, lastName: true } });
    const title = `${fullName(u)} — oʻzi oʻchirgan esse: «${e.prompt.slice(0, 60)}»`;
    await this.trash.remove({ kind: "ESSAY", id, title, actorId: userId });
    // Yagona AI esse tekshirilmay o'chirildi: bir martalik imkoniyat qaytadi. To'lanmagan ustoz essesini o'chirish uni qaytarmaydi
    if (e.mode === "AI" && !(await this.prisma.essay.count({ where: { userId, mode: "AI", enteredById: null } })))
      await this.prisma.trialUse.deleteMany({ where: { userId, kind: "ESSAY" } });
    return { ok: true };
  }

  async detail(userId: string, id: string): Promise<MyEssayDetail> {
    const e = await this.prisma.essay.findFirst({ where: { id, userId, ...visibleToStudent }, include: { ...reviewInclude, payment: true, voice: true } });
    if (!e) throw new NotFoundException("Esse topilmadi");
    const p = e.payment;
    // Ustoz kiritgan esse: o'quvchi faqat ustoz bahosini ko'radi (AI bahosi, xatolari va AI o'qigan matn ko'rsatilmaydi).
    // Matn faqat ustoz unga belgi qo'ygan bo'lsa (belgilar matnga bog'langan)
    // Ustoz hali baholamagan: qo'ygan belgilari qoralama, o'quvchiga chiqmaydi
    const graded = e.reviews.some((r) => r.source === "TEACHER");
    const ann = graded ? ((e.annotations as EssayAnnotations | null) ?? null) : null;
    const entered = !!e.enteredById;
    const reviews = entered ? e.reviews.filter((r) => r.source === "TEACHER") : e.reviews;
    return {
      ...this.summary(e),
      text: entered && !ann?.text.length ? null : e.text,
      pages: e.imageUrls.length,
      priceUzs: e.priceUzs,
      error: e.status === "AI_FAILED" && !e.enteredById ? (e.error ?? "AI hozir javob bermadi. Birozdan keyin qayta urinib koʻring.") : null,
      payment: p
        ? { id: p.id, planName: "Esse tekshiruvi", amountUzs: p.amountUzs, status: p.status, reviewNote: p.reviewNote, createdAt: p.createdAt.toISOString() }
        : null,
      reviews: reviews.map(toReviewView),
      voice: toVoiceView(e.voice),
      annotations: ann,
    };
  }

  /** Varaq rasmi: egasi yoki «Esselar» ruxsati bor xodim */
  async page(user: JwtUser, id: string, n: number, full = false): Promise<{ mime: string; data: Buffer }> {
    // Boshqaning varag'i faqat «Esselar» ruxsati bor xodimga
    const staff = STAFF_ROLES.includes(user.role) && can(user, "ESSAYS");
    // O'quvchi: faqat o'ziga ko'rinadigan esse (ustoz kiritgani — baholangandan keyin)
    const e = await this.prisma.essay.findFirst({ where: { id, ...(staff ? {} : visibleToStudent) }, select: { userId: true, imageUrls: true } });
    if (!e) throw new NotFoundException("Esse topilmadi");
    if (e.userId !== user.sub && !staff) throw new ForbiddenException("Ruxsat yoʻq");
    const rel = e.imageUrls[n];
    const p = rel ? await readPage(this.abs(rel), full) : null;
    if (!p) throw new NotFoundException("Varaq topilmadi");
    return { mime: p.webp ? MIME.webp : MIME[sniffImage(p.data) ?? "jpg"], data: p.data };
  }

  // ---------------- Ustoz / yordamchi ----------------

  async adminList(status: "pending" | "reviewed"): Promise<AdminHwEssay[]> {
    const rows = await this.prisma.essay.findMany({
      where: status === "pending" ? { mode: "TEACHER", status: "SUBMITTED" } : { mode: "TEACHER", status: "REVIEWED" },
      orderBy: status === "pending" ? { updatedAt: "asc" } : { updatedAt: "desc" },
      take: status === "pending" ? 200 : 100,
      include: adminInclude,
    });
    return rows.map(toAdminEssay);
  }

  /** Istalgan esse (AI yoki ustoz) to'liq: matn, varaqlar, AI va ustoz baholari */
  async adminDetail(id: string): Promise<AdminHwEssay> {
    const e = await this.prisma.essay.findUnique({ where: { id }, include: adminInclude });
    // Ustoz kiritgan qoralama ham ochiladi: uni ustoz AI'siz baholashi mumkin
    if (!e || (e.status === "DRAFT" && !e.enteredById)) throw new NotFoundException("Esse topilmadi");
    return toAdminEssay(e);
  }

  async review(actorId: string, id: string, d: TeacherEssayReviewInput) {
    const e = await this.prisma.essay.findUnique({
      where: { id },
      include: { user: { select: { telegramId: true } }, batch: { select: { publishedAt: true } } },
    });
    if (!e || (e.status === "DRAFT" && !e.enteredById)) throw new NotFoundException("Esse topilmadi");
    // AI esse: AI baholagandan keyin ustoz ham baholay oladi (oxirgi so'z ustozda). Holati o'zgarmaydi
    const aiMode = e.mode === "AI";
    // Ustoz kiritgan esse: AI'siz ham baholanadi (AI tekshirayotgan payt bundan mustasno)
    const entered = !!e.enteredById;
    if (entered && !e.imageUrls.length) throw new ConflictException("Avval varaq rasmini yuklang");
    if (entered && e.status === "AI_CHECKING") throw new ConflictException("AI tekshirmoqda: tugagach baholang");
    if (aiMode && !entered && e.status !== "AI_CHECKED") throw new ConflictException("AI hali baholamagan: AI tekshiruvi tugagach baholang");
    if (!aiMode && e.status !== "SUBMITTED" && e.status !== "REVIEWED") throw new ConflictException("Esse hali toʻlanmagan");
    // Rasmiy mezon: 12 band (har biri 0..2) yoki maxsus holat (2 yoki 0 ball)
    if (!d.special && !d.criteria.length) throw new BadRequestException("Mezonning 12 bandi boʻyicha ball qoʻying");
    const r = rubricScore(d.special, d.criteria);
    const criteria = r.criteria.map((c) => ({ ...c, comment: d.criteria.find((x) => x.key === c.key)?.comment || null }));
    const total = r.total;
    // Qayta baholashda eski ustoz bahosi audit jurnalida qoladi (qaysi ball qo'yilgan edi, kim qo'ygan)
    const written = await writeTeacherReview(this.prisma, {
      id,
      actorId,
      data: { criteria, special: d.special, totalScore: total, feedback: d.feedback },
      setReviewed: e.status !== "AI_CHECKED",
    });
    // Xuddi shu baho (ikki marta bosildi): yozuv, audit va xabar takrorlanmaydi
    if (!written) return { totalScore: total };
    const { prev } = written;
    const first = aiMode ? !prev : e.status === "SUBMITTED";
    // Ustoz kiritgan esse: o'quvchi AI natijasini ko'rmagan, bu birinchi xabar
    const head = e.enteredById
      ? first
        ? " tekshirildi"
        : " qayta baholandi"
      : aiMode && first
        ? "ni ustoz ham tekshirdi"
        : first
          ? " tekshirildi"
          : " qayta baholandi";
    await this.prisma.auditLog.create({
      data: { actorId, action: "essay.review", entity: "Essay", entityId: id, meta: { total, prev: prev ? JSON.parse(JSON.stringify(prev)) : null } },
    });
    // Guruh essesi e'lon qilinmagan bo'lsa xabar yo'q: «E'lon qilish» bosilganda hammasiga birdan boradi
    if (e.batch && !e.batch.publishedAt) return { totalScore: total };
    await this.notify.sendWithButton(
      e.user.telegramId,
      `📝 <b>Essengiz${head}</b>\n«${esc(e.prompt.slice(0, 80))}»\nBall: <b>${formatScore(total)} / ${ESSAY_MAX_SCORE}</b>`,
      this.env.MINIAPP_URL ? { text: "Natijani koʻrish", webAppUrl: `${this.env.MINIAPP_URL.replace(/\/$/, "")}/essays/${id}` } : undefined,
    );
    return { totalScore: total };
  }

  /** Ustozning belgilari: varaqlar soni va matn uzunligidan oshmasligi tekshiriladi */
  async saveAnnotations(actorId: string, id: string, d: EssayAnnotations) {
    const e = await this.prisma.essay.findUnique({ where: { id }, select: { mode: true, imageUrls: true, text: true } });
    if (!e) throw new NotFoundException("Esse topilmadi");
    if (d.pages.length > e.imageUrls.length) throw new BadRequestException("Varaqlar soni mos emas");
    const len = e.text?.length ?? 0;
    if (d.text.some((m) => m.end > len || m.start >= m.end)) throw new BadRequestException("Matndagi belgi chegarasi notoʻgʻri");
    await this.prisma.essay.update({ where: { id }, data: { annotations: d } });
    await this.prisma.auditLog.create({ data: { actorId, action: "essay.annotate", entity: "Essay", entityId: id, meta: { marks: countMarks(d) } } });
    return { ok: true, counts: countMarks(d) };
  }

  // ---------------- Yordamchilar ----------------

  private summary(e: EssayWithReviews): MyEssaySummary {
    // Ustoz bahosi bo'lsa u, aks holda AI bahosi
    const r = [...e.reviews].sort((a, b) => Number(a.source === "TEACHER") - Number(b.source === "TEACHER")).pop();
    return {
      id: e.id,
      // Ustoz kiritgan esseni ustoz baholagan: o'quvchiga «Ustoz tekshiruvi» bo'lib ko'rinadi (ichida AI ishlagan bo'lsa ham)
      mode: e.enteredById ? "TEACHER" : e.mode,
      prompt: e.prompt,
      // Ustoz kiritgan esse o'quvchiga faqat baholangach ko'rinadi: keyingi AI jarayoni unga ko'rsatilmaydi
      status: e.enteredById ? "REVIEWED" : e.status,
      score: r ? { total: r.totalScore, max: ESSAY_MAX_SCORE } : null,
      source: r?.source ?? null,
      bands: r ? essayBands(r.criteria, r.special) : [],
      groupEssay: !!e.batchId,
      createdAt: e.createdAt.toISOString(),
    };
  }

  private async own(userId: string, id: string) {
    const e = await this.prisma.essay.findFirst({ where: { id, userId, enteredById: null } });
    if (!e) throw new NotFoundException("Esse topilmadi");
    return e;
  }

  private abs(rel: string) {
    const p = resolve(join(this.mediaRoot, rel));
    if (!p.startsWith(join(this.mediaRoot, "essays") + "/")) throw new Error("bad essay path");
    return p;
  }
}
