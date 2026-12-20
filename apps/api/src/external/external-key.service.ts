import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@onatili/db";
import { KEY_ANNUL, applyKeyEdits, normalizeKey, type ExternalKeyEdits } from "@onatili/shared";
import { PrismaService } from "../prisma/prisma.service";
import { ExternalRegradeService, type RegradeResult } from "./external-regrade.service";

/** Bitta savol: yangi kalit ("B", "AC", "annul") yoki null — skanerdagi asl kalitga qaytarish */
export interface KeyChange {
  q: number;
  key: string | null;
}

const NO_LETTERS = "Bu test kalit harflarisiz yuklangan. Skaner faylini «Qayta yuklash» bilan shu testga bir marta yuklang, keyin kalitni tahrirlash mumkin";

/**
 * Esse tekshiruvi boshlangandan keyin ustoz kalitni o'zgartiradi yoki savolni bekor qiladi: javoblar skaner bahosi va
 * o'quvchi harflaridan qayta hisoblanadi, test bali yangi kalit bilan (pasayishi ham mumkin), kiritilgan esse saqlanadi.
 * O'quvchilarga xabar yuborilmaydi.
 */
@Injectable()
export class ExternalKeyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly regrader: ExternalRegradeService,
  ) {}

  async edit(actorId: string, testId: string, changes: KeyChange[]): Promise<RegradeResult & { keyEdits: ExternalKeyEdits }> {
    const t = await this.prisma.externalTest.findUnique({ where: { id: testId }, select: { answerKey: true, keyEdits: true, questionCount: true } });
    if (!t) throw new NotFoundException("Test topilmadi");
    if (!t.answerKey.some(Boolean)) throw new BadRequestException(NO_LETTERS);
    const before = (t.keyEdits ?? {}) as ExternalKeyEdits;
    const edits = nextEdits(before, changes, t.answerKey, t.questionCount);
    const rows = await this.prisma.externalResult.findMany({ where: { testId }, select: { id: true, scanAnswers: true, choices: true } });
    const letterEdit = Object.values(edits).some((e) => e !== KEY_ANNUL);
    if (rows.some((r) => r.scanAnswers == null || (letterEdit && !r.choices.length))) throw new BadRequestException(NO_LETTERS);
    const answers = new Map(rows.map((r) => [r.id, applyKeyEdits(r.scanAnswers ?? "", r.choices, edits)]));
    const res = await this.regrader.regrade(actorId, testId, {
      answers,
      allowLower: true,
      testData: { keyEdits: edits as Prisma.InputJsonValue },
      action: "external.key",
      meta: { before, after: edits },
    });
    return { ...res, keyEdits: edits };
  }
}

/** Joriy o'zgarishlarga yangilarini qo'shadi; asl kalitga teng yoki null bo'lsa o'zgarish olib tashlanadi */
export function nextEdits(before: ExternalKeyEdits, changes: KeyChange[], answerKey: string[], questionCount: number): ExternalKeyEdits {
  const edits = { ...before };
  for (const c of changes) {
    if (!Number.isInteger(c.q) || c.q < 1 || c.q > questionCount) throw new BadRequestException(`${c.q}-savol yoʻq`);
    const q = String(c.q);
    if (c.key == null || !c.key.trim()) {
      delete edits[q];
      continue;
    }
    const k = normalizeKey(c.key);
    if (!k) throw new BadRequestException(`${c.q}-savol: kalit harf (A, B, …) yoki «bekor» boʻlishi kerak`);
    if (k !== KEY_ANNUL && !answerKey[c.q - 1]) throw new BadRequestException(`${c.q}-savol harfli emas (yozma): faqat bekor qilish mumkin`);
    if (k === answerKey[c.q - 1]) delete edits[q];
    else edits[q] = k;
  }
  return edits;
}
