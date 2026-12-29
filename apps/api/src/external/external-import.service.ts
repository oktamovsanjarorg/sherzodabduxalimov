import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@onatili/db";
import {
  gradeMilliy,
  isOmrExport,
  milliyTotal,
  parseOmrExport,
  parseTestMatrix,
  type ExternalPreview,
  type ExternalRowInput,
  type ExternalTestInput,
} from "@onatili/shared";
import { PrismaService } from "../prisma/prisma.service";
import { matchRows, type StudentMatch } from "./match-rows";

const rasch = (i: ExternalTestInput) => (i.rasch ?? Prisma.DbNull) as Prisma.InputJsonValue | typeof Prisma.DbNull;
const fullName = (u: { firstName: string; lastName: string | null }) => [u.firstName, u.lastName].filter(Boolean).join(" ");
const json = (x: unknown) => x as Prisma.InputJsonValue;

type Prev = { id: string; key: string; manualMatch: boolean; studentId: string | null; essayScore: number | null };

/**
 * Offline test natijalari: CSV/Excel fayl orqali import. O'quvchi username, keyin ism bo'yicha topiladi.
 * Qayta yuklash: fayl nomi boshqacha bo'lsa ham ustoz tanlagan testga (targetId) yoziladi; esse va qo'lda bog'lash saqlanadi.
 */
@Injectable()
export class ExternalImportService {
  constructor(private readonly prisma: PrismaService) {}

  fromCsv(d: { fileName: string; title: string | null; content: string }): ExternalTestInput {
    if (isOmrExport(d.content)) return this.fromOmr(d);
    let parsed;
    try {
      parsed = parseTestMatrix(d.content);
    } catch (e) {
      throw new BadRequestException(e instanceof Error ? e.message : "Faylni oʻqib boʻlmadi");
    }
    // "test-K7P2QX-matritsa.csv" -> K7P2QX; bo'lmasa fayl nomi
    const code = /test-([A-Z0-9]{4,12})/i.exec(d.fileName)?.[1]?.toUpperCase() ?? d.fileName.replace(/\.[^.]+$/, "").slice(0, 60);
    return {
      source: "CSV",
      code,
      title: d.title?.trim() || `Test ${code}`,
      subject: null,
      questionCount: parsed.questionCount,
      sections: [],
      rasch: null,
      rows: parsed.rows,
    };
  }

  /** Skaner eksporti (Mock22_2026-09-01.csv): bo'limlar, Milliy sertifikat bahosi, o'quvchi harflari va kalit bilan */
  private fromOmr(d: { fileName: string; title: string | null; content: string }): ExternalTestInput {
    const date = /(\d{4}-\d{2}-\d{2})/.exec(d.fileName)?.[1] ?? null;
    let p;
    try {
      p = parseOmrExport(d.content, date);
    } catch (e) {
      throw new BadRequestException(e instanceof Error ? e.message : "Faylni oʻqib boʻlmadi");
    }
    const rasch = p.milliy ? gradeMilliy(p.rows) : null;
    const code = d.fileName.replace(/\.[^.]+$/, "").slice(0, 60);
    const when = date ? ` · ${date.split("-").reverse().join(".")}` : "";
    const title = d.title?.trim() || `${p.exam ?? code}${when}`;
    const { questionCount, sections, answerKey, rows } = p;
    return { source: "CSV", code, title, subject: null, questionCount, sections, rasch, answerKey, rows };
  }

  private async match(rows: ExternalRowInput[], taken?: Set<string>): Promise<Map<string, StudentMatch>> {
    const students = await this.prisma.studentProfile.findMany({
      where: { user: { role: "STUDENT" } },
      select: { id: true, groupId: true, user: { select: { firstName: true, lastName: true, username: true } }, _count: { select: { externalResults: true } } },
    });
    const people = students.map((s) => ({
      id: s.id,
      name: fullName(s.user),
      username: s.user.username,
      weight: s.groupId ? 2 : s._count.externalResults ? 1 : 0,
    }));
    return matchRows(rows, people, taken);
  }

  /** Esse ballari kiritilgan Milliy sinovga «Sertifikat» ustunlarisiz fayl yozilmaydi: test bali yo'qolib, yakuniy ball o'chib ketardi */
  private async keepEssays(testId: string, input: ExternalTestInput) {
    if (input.rows.every((r) => r.testScore != null)) return;
    const essays = await this.prisma.externalResult.count({ where: { testId, essayScore: { not: null }, testScore: { not: null } } });
    if (essays)
      throw new BadRequestException(
        `Bu sinovda ${essays} ta esse balli bor, faylda esa Milliy sertifikat ballari yoʻq. Skanerdan olingan toʻliq faylni tanlang yoki yangi sinov qilib yuklang`,
      );
  }

  /** Qaysi testga yoziladi: tanlangani yoki shu fayl kodidagi (bo'lmasa yangi) */
  private async targetOf(input: ExternalTestInput, targetId?: string | null) {
    if (targetId) {
      const t = await this.prisma.externalTest.findUnique({ where: { id: targetId }, select: { id: true, title: true } });
      if (!t) throw new NotFoundException("Yangilanadigan test topilmadi");
      return t;
    }
    return this.prisma.externalTest.findUnique({ where: { source_code: { source: input.source, code: input.code } }, select: { id: true, title: true } });
  }

  async preview(input: ExternalTestInput, targetId?: string | null): Promise<ExternalPreview> {
    const existing = await this.targetOf(input, targetId);
    const { rows, ...test } = input;
    const match = await this.match(rows);
    return {
      test: { ...test, participants: rows.length, alreadyImported: Boolean(existing), target: existing },
      rows: rows.map((r) => ({
        key: r.key,
        name: r.name,
        username: r.username,
        percent: r.percent,
        scaledScore: r.scaledScore,
        grade: r.grade,
        match: match.get(r.key) ?? null,
      })),
    };
  }

  /** Qayta import: natijalar yangilanadi; esse va qo'lda bog'langan o'quvchi saqlanadi; ustoz o'zgartirgan kalit tozalanadi (fayl asosiy) */
  async save(actorId: string, input: ExternalTestInput, targetId?: string | null): Promise<{ id: string; created: number; updated: number; matched: number }> {
    if (!input.rows.length) throw new BadRequestException("Testda hali natija yoʻq");
    const existing = await this.targetOf(input, targetId);
    if (existing) await this.keepEssays(existing.id, input);
    const test = await this.upsertTest(actorId, input, existing);
    const old = await this.oldRows(test.id);
    const match = await this.match(input.rows, new Set(old.flatMap((r) => (r.manualMatch && r.studentId ? [r.studentId] : []))));
    const inFile = new Set([...match.values()].map((m) => m.studentId));
    const prevOf = previous(old, new Set(input.rows.map((r) => r.key)));
    let created = 0;
    let matched = 0;
    await this.prisma.$transaction(
      input.rows.map((r) => {
        const auto = match.get(r.key)?.studentId ?? null;
        const prev = prevOf(r.key, auto);
        // Avval bog'langan, keyin ismi o'zgargan o'quvchi: natijasi undan uzilib qolmasin (u faylda boshqa qatorga mos kelmagan bo'lsa)
        const kept = prev?.studentId && !inFile.has(prev.studentId) ? prev.studentId : null;
        const studentId = prev?.manualMatch ? prev.studentId : (auto ?? kept);
        if (studentId) matched++;
        if (!prev) created++;
        const data = rowData(r, studentId, prev);
        return prev
          ? this.prisma.externalResult.update({ where: { id: prev.id }, data: { ...data, key: r.key } })
          : this.prisma.externalResult.create({ data: { ...data, testId: test.id, key: r.key } });
      }),
    );
    await this.prisma.auditLog.create({
      data: {
        actorId,
        action: "external.import",
        entity: "ExternalTest",
        entityId: test.id,
        meta: { source: input.source, code: input.code, rows: input.rows.length, matched, into: targetId ?? null },
      },
    });
    return { id: test.id, created, updated: input.rows.length - created, matched };
  }

  private async upsertTest(actorId: string, input: ExternalTestInput, existing: { id: string } | null) {
    const meta = {
      questionCount: input.questionCount,
      sections: json(input.sections),
      rasch: rasch(input),
      answerKey: input.answerKey ?? [],
      keyEdits: json({}),
    };
    // Mavjud testning nomi va kodi o'zgarmaydi (ustoz qo'ygan nom qoladi)
    if (existing) return this.prisma.externalTest.update({ where: { id: existing.id }, data: meta });
    const takenAt = input.rows
      .map((r) => r.submittedAt)
      .filter((x): x is string => !!x)
      .sort()[0];
    return this.prisma.externalTest.create({
      data: {
        ...meta,
        source: input.source,
        code: input.code,
        title: input.title,
        subject: input.subject,
        takenAt: takenAt ? new Date(takenAt) : new Date(),
        importedById: actorId,
      },
    });
  }

  private oldRows(testId: string): Promise<Prev[]> {
    return this.prisma.externalResult.findMany({
      where: { testId },
      select: { id: true, key: true, manualMatch: true, studentId: true, essayScore: true },
    });
  }
}

/**
 * Avvalgi qatorni topish: avval kalit (ism), topilmasa shu o'quvchiga bog'langan yagona qator
 * (skanerda ism boshqacha yozilgan bo'lsa ham esse yo'qolmaydi). Bir qator ikki marta olinmaydi.
 */
function previous(old: Prev[], incoming: Set<string>) {
  const byKey = new Map(old.map((r) => [r.key, r]));
  const count = new Map<string, number>();
  for (const r of old) if (r.studentId) count.set(r.studentId, (count.get(r.studentId) ?? 0) + 1);
  const taken = new Set<string>();
  return (key: string, studentId: string | null): Prev | undefined => {
    let p = byKey.get(key);
    if (p && taken.has(p.id)) p = undefined;
    // Faqat yangi faylda ismi uchramaydigan eski qator (o'z ismi bilan kelgan qatorni o'g'irlamaslik uchun)
    if (!p && studentId && count.get(studentId) === 1) p = old.find((r) => r.studentId === studentId && !taken.has(r.id) && !incoming.has(r.key));
    if (p) taken.add(p.id);
    return p;
  };
}

/** Fayl qatoridan saqlanadigan maydonlar; esse saqlanadi va umumiy ball shu bilan qayta hisoblanadi */
function rowData(r: ExternalRowInput, studentId: string | null, prev: Prev | undefined) {
  const essayScore = prev?.essayScore ?? null;
  const total = r.testScore != null ? milliyTotal(r.testScore, essayScore) : { scaledScore: r.scaledScore, grade: r.grade };
  return {
    name: r.name,
    username: r.username,
    studentId,
    correct: r.correct,
    wrong: r.wrong,
    blank: r.blank,
    score: r.score,
    maxScore: r.maxScore,
    percent: r.percent,
    scaledScore: total.scaledScore,
    grade: total.grade,
    testScore: r.testScore,
    essayScore,
    sections: json(r.sections),
    answers: r.answers,
    scanAnswers: r.answers,
    choices: r.choices ?? [],
    submittedAt: r.submittedAt ? new Date(r.submittedAt) : null,
    durationSec: r.durationSec,
  };
}
