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
import { type Prev, previousRows, takenStudents } from "./previous-rows";

type Tx = Prisma.TransactionClient;
type Db = Pick<Tx, "studentProfile" | "externalTest" | "externalResult">;
type Saved = { id: string; created: number; updated: number; matched: number };
const rasch = (i: ExternalTestInput) => (i.rasch ?? Prisma.DbNull) as Prisma.InputJsonValue | typeof Prisma.DbNull;
const fullName = (u: { firstName: string; lastName: string | null }) => [u.firstName, u.lastName].filter(Boolean).join(" ");
const json = (x: unknown) => x as Prisma.InputJsonValue;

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

  private async match(db: Db, rows: ExternalRowInput[], taken?: Set<string>): Promise<Map<string, StudentMatch>> {
    const students = await db.studentProfile.findMany({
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
  private async keepEssays(db: Db, testId: string, input: ExternalTestInput) {
    if (input.rows.every((r) => r.testScore != null)) return;
    const essays = await db.externalResult.count({ where: { testId, essayScore: { not: null }, testScore: { not: null } } });
    if (essays)
      throw new BadRequestException(
        `Bu sinovda ${essays} ta esse balli bor, faylda esa Milliy sertifikat ballari yoʻq. Skanerdan olingan toʻliq faylni tanlang yoki yangi sinov qilib yuklang`,
      );
  }

  /** Qaysi testga yoziladi: tanlangani yoki shu fayl kodidagi (bo'lmasa yangi) */
  private async targetOf(db: Db, input: ExternalTestInput, targetId?: string | null) {
    if (targetId) {
      const t = await db.externalTest.findUnique({ where: { id: targetId }, select: { id: true, title: true } });
      if (!t) throw new NotFoundException("Yangilanadigan test topilmadi");
      return t;
    }
    return db.externalTest.findUnique({ where: { source_code: { source: input.source, code: input.code } }, select: { id: true, title: true } });
  }

  async preview(input: ExternalTestInput, targetId?: string | null): Promise<ExternalPreview> {
    const existing = await this.targetOf(this.prisma, input, targetId);
    const { rows, ...test } = input;
    const match = await this.match(this.prisma, rows);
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
  async save(actorId: string, input: ExternalTestInput, targetId?: string | null): Promise<Saved> {
    if (!input.rows.length) throw new BadRequestException("Testda hali natija yoʻq");
    // Navbat bilan va bittada: shu fayl ayni paytda ikkinchi marta yuborilsa (ikki marta bosilsa), birinchisi yozganini ko'rib ustidan yangilaydi
    return this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('external-import'))`;
        return this.write(tx, actorId, input, targetId);
      },
      { maxWait: 15_000, timeout: 120_000 },
    );
  }

  private async write(tx: Tx, actorId: string, input: ExternalTestInput, targetId?: string | null): Promise<Saved> {
    const existing = await this.targetOf(tx, input, targetId);
    if (existing) await this.keepEssays(tx, existing.id, input);
    const test = await this.upsertTest(tx, actorId, input, existing);
    const old = await this.oldRows(tx, test.id);
    const match = await this.match(tx, input.rows, takenStudents(old, input.rows));
    const inFile = new Set([...match.values()].map((m) => m.studentId));
    const prevOf = previousRows(old, input.rows, (key) => match.get(key)?.studentId ?? null);
    // Ikki adashning kaliti almashsa, biri ikkinchisiga to'qnashmasin: avval vaqtincha nom
    const renamed = [...prevOf].flatMap(([key, p]) => (p.key === key ? [] : [p.id]));
    let created = 0;
    let matched = 0;
    for (const id of renamed) await tx.externalResult.update({ where: { id }, data: { key: `~${id}` } });
    for (const r of input.rows) {
      const auto = match.get(r.key)?.studentId ?? null;
      const prev = prevOf.get(r.key);
      // Avval bog'langan, keyin ismi o'zgargan o'quvchi: natijasi undan uzilib qolmasin (u faylda boshqa qatorga mos kelmagan bo'lsa)
      const kept = prev?.studentId && !inFile.has(prev.studentId) ? prev.studentId : null;
      const studentId = prev?.manualMatch ? prev.studentId : (auto ?? kept);
      if (studentId) matched++;
      if (!prev) created++;
      // Natija boshqa o'quvchiga o'tdi: unga hali xabar yuborilmagan (qo'lda bog'lashdagi kabi)
      const unsent = prev && prev.studentId !== studentId ? { notifiedAt: null, essayNotifiedAt: null } : {};
      const data = { ...rowData(r, studentId, prev), ...unsent };
      if (prev) await tx.externalResult.update({ where: { id: prev.id }, data: { ...data, key: r.key } });
      else await tx.externalResult.create({ data: { ...data, testId: test.id, key: r.key } });
    }
    await tx.auditLog.create({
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

  private async upsertTest(tx: Tx, actorId: string, input: ExternalTestInput, existing: { id: string } | null) {
    const meta = {
      questionCount: input.questionCount,
      sections: json(input.sections),
      rasch: rasch(input),
      answerKey: input.answerKey ?? [],
      keyEdits: json({}),
    };
    // Mavjud testning nomi va kodi o'zgarmaydi (ustoz qo'ygan nom qoladi)
    if (existing) return tx.externalTest.update({ where: { id: existing.id }, data: meta });
    const takenAt = input.rows
      .map((r) => r.submittedAt)
      .filter((x): x is string => !!x)
      .sort()[0];
    return tx.externalTest.create({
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

  private oldRows(tx: Tx, testId: string): Promise<Prev[]> {
    return tx.externalResult.findMany({
      where: { testId },
      select: { id: true, key: true, manualMatch: true, studentId: true, essayScore: true, scanAnswers: true },
    });
  }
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
