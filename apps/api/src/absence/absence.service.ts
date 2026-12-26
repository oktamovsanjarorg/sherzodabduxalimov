import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma } from "@onatili/db";
import {
  ABSENCE_LABELS,
  ABSENCE_TEXT_MAX,
  absenceSaid,
  absenceWord,
  type AbsenceAhead,
  type AbsenceKind,
  type AbsenceNoticeInput,
  type AbsenceSourceName,
} from "@onatili/shared";
import { dateCol, ymdOf } from "../billing/offline-period";
import { PrismaService } from "../prisma/prisma.service";
import { absenceAhead, mayChange } from "./ahead";
import { reasonOf, speakerOf, speakerSelect } from "./reason";

/** «Boshqa» bosilgach shu vaqt ichida yozilgan matn sabab bo'ladi; keyin yozilgani oddiy xabar bo'lib ustozga boradi */
const PROMPT_TTL_MS = 2 * 3600_000;

export type AbsenceReply =
  /** saved: yozildi; already: oldin javob berilgan (text — «Kasal, onasi aytdi») */
  { status: "saved" | "already"; text: string } | { status: "write" | "came" | "denied" };

const profileSelect = { id: true, group: { select: { schedule: true } }, ...speakerSelect } satisfies Prisma.StudentProfileSelect;

@Injectable()
export class AbsenceService {
  constructor(private readonly prisma: PrismaService) {}

  // ---------------- Botdagi «Nega kelmadi?» ----------------

  /** Tugma bosildi. «Boshqa» bo'lsa sabab keyingi matndan olinadi (takeText) */
  async answer(telegramId: number, attendanceId: string, kind: AbsenceKind): Promise<AbsenceReply> {
    const who = await this.prisma.user.findUnique({ where: { telegramId: BigInt(telegramId) }, select: { id: true } });
    if (!who) return { status: "denied" };
    if (kind !== "OTHER") return this.save(attendanceId, who.id, kind, null);
    const { closed } = await this.open(attendanceId, who.id);
    if (closed) return closed;
    const data = { attendanceId, createdAt: new Date() };
    await this.prisma.absencePrompt.upsert({ where: { telegramId: BigInt(telegramId) }, update: data, create: { telegramId: BigInt(telegramId), ...data } });
    return { status: "write" };
  }

  /** Botga yozilgan matn: «Boshqa»dan keyin bo'lsa sabab sifatida olinadi, aks holda null (oddiy xabar) */
  async takeText(telegramId: number, userId: string, raw: string): Promise<AbsenceReply | null> {
    const id = BigInt(telegramId);
    const prompt = await this.prisma.absencePrompt.findUnique({ where: { telegramId: id } });
    if (!prompt) return null;
    const text = raw.trim();
    const fresh = Date.now() - prompt.createdAt.getTime() < PROMPT_TTL_MS;
    if (fresh && text.length < 2) return null;
    await this.prisma.absencePrompt.deleteMany({ where: { telegramId: id } });
    if (!fresh) return null;
    const r = await this.save(prompt.attendanceId, userId, "OTHER", Array.from(text).slice(0, ABSENCE_TEXT_MAX).join(""));
    // Shu orada boshqasi javob bergan yoki ustoz tuzatgan: yozgani yo'qolmasin, oddiy xabar bo'lib ustozga boradi
    return r.status === "saved" ? r : null;
  }

  /** Savol hali ochiqmi va bu odam javob bera oladimi */
  private async open(attendanceId: string, userId: string): Promise<{ closed: AbsenceReply } | { closed: null; by: AbsenceSourceName }> {
    const a = await this.prisma.attendance.findUnique({ where: { id: attendanceId }, include: { student: { select: speakerSelect } } });
    const by = a && speakerOf(a.student, userId);
    if (!by) return { closed: { status: "denied" } };
    const reason = reasonOf(a);
    if (reason) return { closed: { status: "already", text: absenceSaid(reason) } };
    if (a.status !== "ABSENT") return { closed: { status: "came" } };
    return { closed: null, by };
  }

  private async save(attendanceId: string, userId: string, kind: AbsenceKind, text: string | null): Promise<AbsenceReply> {
    const o = await this.open(attendanceId, userId);
    if (o.closed) return o.closed;
    const { count } = await this.prisma.attendance.updateMany({
      where: { id: attendanceId, status: "ABSENT", reasonAt: null },
      data: { reasonKind: kind, reasonText: text, reasonBy: o.by, reasonAt: new Date() },
    });
    // Ikkinchisi bir lahza oldin javob bergan
    if (!count) return (await this.open(attendanceId, userId)).closed ?? { status: "came" };
    const word = absenceWord({ kind, text });
    // Ustoz «Xabarlar»da ham ko'radi, lekin javob kutmaydi
    await this.prisma.chatMessage.create({
      data: { userId, direction: "IN", text: `Kelmagani sababi: ${kind === "OTHER" ? word : ABSENCE_LABELS[kind]}`, via: "system", handledAt: new Date() },
    });
    return { status: "saved", text: word };
  }

  // ---------------- Oldindan aytish (ilova) ----------------

  async tell(userId: string, d: AbsenceNoticeInput): Promise<AbsenceAhead | null> {
    const sp = await this.prisma.studentProfile.findFirst({ where: d.studentId ? { id: d.studentId } : { userId }, select: profileSelect });
    const by = sp && speakerOf(sp, userId);
    if (!by) throw new NotFoundException(d.studentId ? "Farzand topilmadi" : "Oʻquvchi topilmadi");
    const date = dateCol(d.date);
    const old = await this.prisma.absenceNotice.findUnique({ where: { studentId_date: { studentId: sp.id, date } }, select: { by: true } });
    if (old && !mayChange(old.by, by)) throw new ConflictException("Bu kunni ota-onangiz aytib boʻlgan");
    const ahead = await absenceAhead(this.prisma, sp, by);
    if (!old && !ahead?.days.includes(d.date)) throw new BadRequestException("Bu kunga oldindan aytib boʻlmaydi: dars boshlangan yoki davomat olingan");
    const data = { kind: d.kind, text: d.kind === "OTHER" ? (d.text ?? null) : null, by };
    await this.prisma.absenceNotice.upsert({
      where: { studentId_date: { studentId: sp.id, date } },
      update: data,
      create: { studentId: sp.id, date, ...data },
    });
    return absenceAhead(this.prisma, sp, by);
  }

  async cancel(userId: string, id: string): Promise<AbsenceAhead | null> {
    const n = await this.prisma.absenceNotice.findUnique({ where: { id }, include: { student: { select: profileSelect } } });
    const by = n && speakerOf(n.student, userId);
    if (!by) throw new NotFoundException("Topilmadi");
    if (!mayChange(n.by, by)) throw new ConflictException("Buni ota-onangiz aytgan: faqat ular bekor qiladi");
    const marked = await this.prisma.attendance.count({ where: { studentId: n.studentId, date: n.date } });
    if (marked) throw new ConflictException(`${ymdOf(n.date).split("-").reverse().join(".")} davomati olingan, endi bekor qilib boʻlmaydi`);
    await this.prisma.absenceNotice.deleteMany({ where: { id } });
    return absenceAhead(this.prisma, n.student, by);
  }
}
