import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@onatili/db";
import { answerTotals, gradeMilliy, milliyTotal, type ExternalRowInput, type ExternalSectionScore } from "@onatili/shared";
import { PrismaService } from "../prisma/prisma.service";
import { lockTest } from "./lock-test";

/** Qayta hisoblash natijasi: nechta o'quvchi, nechtasining umumiy bali oshdi */
export interface RegradeResult {
  total: number;
  raised: number;
  unchanged: number;
  /** Bo'lmasligi kerak (test bali pasaymaydi): tekshiruv uchun */
  lowered: number;
}

type Stored = {
  id: string;
  key: string;
  answers: string;
  sections: Prisma.JsonValue;
  testScore: number | null;
  essayScore: number | null;
  scaledScore: number | null;
  grade: string | null;
};

/** Qayta hisoblash sozlamalari: kalit o'zgarganda javoblar yangilanadi va ball pasayishi ham mumkin */
export interface RegradeOptions {
  /** Yangi javoblar qatori (resultId → c/w/b…); berilmasa saqlangani */
  answers?: Map<string, string>;
  /** true: yangi hisob qanday chiqsa shunday (kalit o'zgardi). false: hech kimniki pasaymaydi */
  allowLower?: boolean;
  /** Test qatoriga qo'shimcha yoziladigan maydonlar (masalan keyEdits) */
  testData?: Prisma.ExternalTestUpdateInput;
  action?: string;
  meta?: Record<string, unknown>;
}

/** Saqlangan qatordan gradeMilliy kutadigan ko'rinish (faqat javoblar va bo'limlar kerak) */
const asRow = (r: Stored): ExternalRowInput => ({
  key: r.key,
  telegramId: null,
  name: "",
  username: null,
  correct: 0,
  wrong: 0,
  blank: 0,
  score: 0,
  maxScore: 0,
  percent: 0,
  scaledScore: null,
  grade: null,
  testScore: null,
  sections: (r.sections ?? []) as unknown as ExternalSectionScore[],
  answers: r.answers,
  submittedAt: null,
  durationSec: null,
});

/**
 * Offline Milliy testni saqlangan javoblardan qayta baholash: Rasch qayta kalibrlanadi, test bali hozirgi formula
 * (milliyTestT: oddiy foizdan past emas) bilan, umumiy ball esa ustoz kiritgan esse bilan qayta hisoblanadi.
 * Hech kimning test bali pasaymaydi: yangi hisob eskisidan past chiqsa eski qiymat (bo'limlari bilan) qoladi.
 * O'quvchilarga xabar yuborilmaydi.
 */
@Injectable()
export class ExternalRegradeService {
  constructor(private readonly prisma: PrismaService) {}

  async regrade(actorId: string, testId: string, opts: RegradeOptions = {}): Promise<RegradeResult> {
    const updates = await this.prisma.$transaction((tx) => this.write(tx, testId, opts), { timeout: 60_000 });
    const raised = updates.filter((u) => (u.scaledScore ?? 0) > (u.r.scaledScore ?? 0)).length;
    const lowered = updates.filter((u) => (u.scaledScore ?? 0) < (u.r.scaledScore ?? 0)).length;
    const changes = updates
      .filter((u) => u.scaledScore !== u.r.scaledScore || u.grade !== u.r.grade)
      .map((u) => ({ resultId: u.r.id, from: u.r.scaledScore, to: u.scaledScore, gradeFrom: u.r.grade, gradeTo: u.grade }));
    await this.prisma.auditLog.create({
      data: {
        actorId,
        action: opts.action ?? "external.regrade",
        entity: "ExternalTest",
        entityId: testId,
        meta: { ...opts.meta, total: updates.length, raised, lowered, changes } as Prisma.InputJsonValue,
      },
    });
    return { total: updates.length, raised, lowered, unchanged: updates.length - raised - lowered };
  }

  /** O'qish va yozish bitta qulf ostida: shu orada kiritilgan esse balli eskisi bilan hisoblanib qolmaydi */
  private async write(tx: Prisma.TransactionClient, testId: string, opts: RegradeOptions) {
    await lockTest(tx, testId);
    const test = await tx.externalTest.findUnique({ where: { id: testId }, select: { id: true, sections: true } });
    if (!test) throw new NotFoundException("Test topilmadi");
    const rows: Stored[] = await tx.externalResult.findMany({
      where: { testId },
      orderBy: { key: "asc" },
      select: { id: true, key: true, answers: true, sections: true, testScore: true, essayScore: true, scaledScore: true, grade: true },
    });
    if (!rows.length || rows.some((r) => r.testScore == null)) throw new BadRequestException("Bu test Milliy sertifikat shkalasida emas");
    const secMeta = (test.sections ?? []) as unknown as Parameters<typeof answerTotals>[1];
    // Javoblar o'zgarsa to'g'ri/xato/bo'sh va bo'limlar ham shu javoblardan qayta sanaladi
    const totals = new Map([...(opts.answers ?? [])].map(([id, a]) => [id, { answers: a, ...answerTotals(a, secMeta) }]));
    const input = rows.map((r) => {
      const t = totals.get(r.id);
      return t ? { ...asRow(r), answers: t.answers, sections: t.sections } : asRow(r);
    });
    const rasch = gradeMilliy(input);
    const updates = rows.map((r, i) => {
      const fresh = input[i];
      const old = r.testScore ?? 0;
      const now = fresh.testScore ?? 0;
      const keep = !opts.allowLower && now < old;
      const testScore = keep ? old : now;
      const sections = keep ? r.sections : (fresh.sections as unknown as Prisma.JsonValue);
      const f = milliyTotal(testScore, r.essayScore);
      return { r, testScore, sections, scaledScore: f.scaledScore, grade: f.grade };
    });
    await tx.externalTest.update({ where: { id: testId }, data: { ...opts.testData, rasch: rasch as unknown as Prisma.InputJsonValue } });
    for (const u of updates) {
      const t = totals.get(u.r.id);
      const counts = t ? { answers: t.answers, correct: t.correct, wrong: t.wrong, blank: t.blank, score: t.score, percent: t.percent } : {};
      await tx.externalResult.update({
        where: { id: u.r.id },
        data: { ...counts, testScore: u.testScore, sections: u.sections as Prisma.InputJsonValue, scaledScore: u.scaledScore, grade: u.grade },
      });
    }
    return updates;
  }
}
