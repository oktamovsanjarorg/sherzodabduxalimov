import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { milliyTotal } from "@onatili/shared";
import { PrismaService } from "../prisma/prisma.service";
import { TrashService } from "../trash/trash.service";
import { ExternalRegradeService } from "./external-regrade.service";

export interface MergeResult {
  /** Ko'chirilgan esse (ball, varaq rasmlari, ovozli izoh) */
  moved: number;
  /** Ikkala testda ham esse bor: ko'chirilmadi, asosiy testdagisi qoldi */
  conflicts: number;
  /** Asosiy testda shu o'quvchi topilmadi */
  unmatched: number;
}

type Row = {
  id: string;
  key: string;
  studentId: string | null;
  manualMatch: boolean;
  outsider: boolean;
  essayScore: number | null;
  testScore: number | null;
  essay: { id: string } | null;
  voice: { id: string } | null;
};
const select = {
  id: true,
  key: true,
  studentId: true,
  manualMatch: true,
  outsider: true,
  essayScore: true,
  testScore: true,
  essay: { select: { id: true } },
  voice: { select: { id: true } },
} as const;
const hasEssay = (r: Row) => r.essayScore != null || !!r.essay || !!r.voice;

/**
 * Bir test ikki marta yuklanib qolganda (fayl nomi boshqa bo'lgani uchun yangi test ochilgan): takror testdagi
 * essalar, varaq rasmlari, ovozli izohlar va qo'lda bog'lashlar asosiy testga ko'chadi, takror test korzinkaga tushadi.
 * Javoblar va test bali asosiy testdagidek qoladi; umumiy ball kiritilgan esse bilan qayta hisoblanadi. Xabar yuborilmaydi.
 */
@Injectable()
export class ExternalMergeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly trash: TrashService,
    private readonly regrader: ExternalRegradeService,
  ) {}

  async merge(actorId: string, targetId: string, sourceId: string): Promise<MergeResult> {
    if (targetId === sourceId) throw new BadRequestException("Boshqa testni tanlang");
    const [target, source] = await Promise.all(
      [targetId, sourceId].map((id) => this.prisma.externalTest.findUnique({ where: { id }, select: { id: true, title: true } })),
    );
    if (!target || !source) throw new NotFoundException("Test topilmadi");
    const [to, from] = await Promise.all(
      [targetId, sourceId].map((testId): Promise<Row[]> => this.prisma.externalResult.findMany({ where: { testId }, select })),
    );
    if (!to.length || to.some((r) => r.testScore == null)) throw new BadRequestException("Asosiy test Milliy sertifikat shkalasida emas");
    const byKey = new Map(to.map((r) => [r.key, r]));
    const byStudent = uniqueBy(to, (r) => r.studentId);
    const ops = [];
    let moved = 0;
    let conflicts = 0;
    let unmatched = 0;
    // Takror testda bir o'quvchining ikki qatori bo'lishi mumkin: ikkinchi esse birinchisining ustidan yozilmaydi
    const filled = new Set(to.filter(hasEssay).map((r) => r.id));
    // Ismi aynan mos qatorlar birinchi
    for (const s of from.sort((a, b) => Number(byKey.has(b.key)) - Number(byKey.has(a.key)) || (b.essayScore ?? 0) - (a.essayScore ?? 0))) {
      const t = byKey.get(s.key) ?? (s.studentId ? byStudent.get(s.studentId) : undefined);
      if (s.manualMatch && t && !t.manualMatch) {
        ops.push(this.prisma.externalResult.update({ where: { id: t.id }, data: { studentId: s.studentId, outsider: s.outsider, manualMatch: true } }));
      }
      if (!hasEssay(s)) continue;
      if (!t) {
        unmatched++;
        continue;
      }
      if (filled.has(t.id)) {
        conflicts++;
        continue;
      }
      filled.add(t.id);
      moved++;
      if (s.essay) ops.push(this.prisma.externalEssay.update({ where: { id: s.essay.id }, data: { resultId: t.id } }));
      if (s.voice) ops.push(this.prisma.voiceNote.update({ where: { id: s.voice.id }, data: { externalResultId: t.id } }));
      // Takror sinov Korzinkadan qaytarilsa, umumiy balida ko'chib ketgan esse qolmasin
      const left = s.testScore == null ? null : milliyTotal(s.testScore, null);
      const total = left ? { scaledScore: left.scaledScore, grade: left.grade } : {};
      ops.push(this.prisma.externalResult.update({ where: { id: s.id }, data: { essayScore: null, ...total } }));
      ops.push(this.prisma.externalResult.update({ where: { id: t.id }, data: { essayScore: s.essayScore } }));
    }
    await this.prisma.$transaction(ops);
    // Umumiy ball ko'chgan esse bilan; test bali o'zgarmaydi (saqlangan javoblardan, pasaymaydi)
    await this.regrader.regrade(actorId, targetId, { action: "external.merge", meta: { sourceId, source: source.title, moved, conflicts, unmatched } });
    // Ko'chirilmagan essalar (ziddiyat, topilmagan) takror test bilan korzinkada turadi: tiklash mumkin
    await this.trash.remove({ kind: "EXTERNAL_TEST", id: sourceId, title: source.title, actorId });
    return { moved, conflicts, unmatched };
  }
}

/** Faqat bir martadan uchragan qiymat bo'yicha (ikki qatorga bog'langan o'quvchida taxmin qilinmaydi) */
function uniqueBy<T>(rows: T[], key: (r: T) => string | null): Map<string, T> {
  const seen = new Map<string, T | null>();
  for (const r of rows) {
    const k = key(r);
    if (k) seen.set(k, seen.has(k) ? null : r);
  }
  return new Map([...seen].filter((e): e is [string, T] => e[1] !== null));
}
