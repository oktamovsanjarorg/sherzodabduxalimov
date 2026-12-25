import { Inject, Injectable, ServiceUnavailableException } from "@nestjs/common";
import type { StudentSummaryReply, StudentSummaryView } from "@onatili/shared";
import { ENV, type Env } from "../../config/env";
import { PrismaService } from "../../prisma/prisma.service";
import { summaryFacts } from "./facts";
import { summaryModel, writeSummary } from "./write";

/** Ustoz ekranda shuncha kutadi (nginx 60 soniyada uzadi). Javob keyinroq kelsa ham saqlanadi, keyingi bosishda tayyor chiqadi */
const WAIT_MS = 50_000;

const viewOf = (row: { lines: string[]; createdAt: Date; factsHash: string } | null, f: { enough: boolean; hash: string }): StudentSummaryView => ({
  summary: row && { lines: row.lines, createdAt: row.createdAt.toISOString() },
  enough: f.enough,
  outdated: !!row && row.factsHash !== f.hash,
});

/** O'quvchi kartasidagi «AI xulosasi»: faqat ustoz so'raganda yoziladi va saqlanadi */
@Injectable()
export class StudentSummaryService {
  /** Hozir yozilayotganlar: ikki marta bosilsa yoki ikki xodim birga so'rasa, AI'ga bitta so'rov ketadi */
  private readonly running = new Map<string, Promise<StudentSummaryReply>>();

  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async view(studentId: string): Promise<StudentSummaryView> {
    const [f, row] = await Promise.all([summaryFacts(this.prisma, studentId), this.prisma.studentSummary.findUnique({ where: { studentId } })]);
    return viewOf(row, f);
  }

  async ask(studentId: string): Promise<StudentSummaryReply> {
    let job = this.running.get(studentId);
    if (!job) {
      job = this.write(studentId).finally(() => this.running.delete(studentId));
      this.running.set(studentId, job);
    }
    let timer: NodeJS.Timeout | undefined;
    const late = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new ServiceUnavailableException("AI sekin javob beryapti. Bir daqiqadan keyin qayta bosing.")), WAIT_MS);
    });
    return Promise.race([job, late]).finally(() => clearTimeout(timer));
  }

  private async write(studentId: string): Promise<StudentSummaryReply> {
    const [f, old] = await Promise.all([summaryFacts(this.prisma, studentId), this.prisma.studentSummary.findUnique({ where: { studentId } })]);
    // Natija kam yoki yangi natija yo'q: AI chaqirilmaydi
    if (!f.enough || old?.factsHash === f.hash) return { ...viewOf(old, f), unchanged: true };
    const model = summaryModel(this.env);
    if (!model) throw new ServiceUnavailableException("AI hozircha ulanmagan.");
    const lines = await writeSummary(model, f.facts).catch((e: Error) => {
      console.error("[ai-summary] xulosa yozilmadi:", e.message);
      throw new ServiceUnavailableException("AI hozir javob bermadi. Birozdan keyin qayta urinib koʻring.");
    });
    const data = { lines, factsHash: f.hash, model: model.model, createdAt: new Date() };
    const row = await this.prisma.studentSummary.upsert({ where: { studentId }, update: data, create: { studentId, ...data } });
    return { ...viewOf(row, f), unchanged: false };
  }
}
