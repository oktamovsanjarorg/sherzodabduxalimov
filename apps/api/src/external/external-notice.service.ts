import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma } from "@onatili/db";
import type { ExternalNoticePart, ExternalNoticeResult } from "@onatili/shared";
import { NotifyService } from "../notify/notify.service";
import { esc } from "../notify/telegram";
import { PrismaService } from "../prisma/prisma.service";
import { VoiceService } from "../voice/voice.service";

const fullName = (u: { firstName: string; lastName: string | null }) => [u.firstName, u.lastName].filter(Boolean).join(" ");

/** Shu qism bo'yicha hali xabar olmagan, o'quvchiga bog'langan natijalar */
const waitingFor = (testId: string, part: ExternalNoticePart): Prisma.ExternalResultWhereInput => ({
  testId,
  studentId: { not: null },
  ...(part === "TEST" ? { notifiedAt: null } : { essayScore: { not: null }, essayNotifiedAt: null }),
});

/** Xabar matni. Ball ataylab yozilmaydi: natija ilovada ochiladi */
function texts(part: ExternalNoticePart, title: string, name: string, hasEssay: boolean) {
  if (part === "ESSAY")
    return {
      student: `📊 <b>Umumiy natijangiz tayyor</b>\n«${title}»: yozma ishingiz tekshirildi, test va yozma ish boʻyicha umumiy ball chiqdi. Natijani ilovada koʻring.`,
      parent: `📊 <b>${name}: umumiy natija tayyor</b>\n«${title}»: yozma ish tekshirildi, test va yozma ish boʻyicha umumiy ball chiqdi. Natijani ilovada koʻring.`,
    };
  if (hasEssay)
    return {
      student: `📊 <b>Test qismi natijangiz tayyor</b>\n«${title}»: natijani, xatolaringizni va oʻrningizni ilovada koʻring. Yozma ish tekshirilgach, umumiy natija alohida yuboriladi.`,
      parent: `📊 <b>${name}: test qismi natijasi tayyor</b>\n«${title}» natijasini ilovada koʻring. Yozma ish tekshirilgach, umumiy natija alohida yuboriladi.`,
    };
  return {
    student: `📊 <b>${title}</b> testi natijangiz tayyor.\nNatijani, xatolaringizni va guruhdagi oʻrningizni ilovada koʻring.`,
    parent: `📊 <b>${name}</b> «${title}» testini topshirdi, natijasi tayyor.\nNatijani ilovada koʻring.`,
  };
}

const studentSelect = {
  user: { select: { firstName: true, lastName: true, telegramId: true, isBlocked: true } },
  parents: { where: { status: "APPROVED" as const }, select: { parent: { select: { telegramId: true } } } },
};
type Student = Prisma.StudentProfileGetPayload<{ select: typeof studentSelect }>;

/**
 * Sinov natijasini o'quvchi va tasdiqlangan ota-onalarga yuborish: test qismi va yozma ish (umumiy natija) alohida.
 * Har qism har o'quvchiga bir marta boradi.
 */
@Injectable()
export class ExternalNoticeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notify: NotifyService,
    private readonly voices: VoiceService,
  ) {}

  /** Shu qism yuborilsa kimga xabar boradi (bloklanganlar kirmaydi) */
  async audience(testId: string, part: ExternalNoticePart) {
    const rows = await this.prisma.externalResult.findMany({
      where: { ...waitingFor(testId, part), student: { user: { isBlocked: false } } },
      select: { student: { select: studentSelect } },
    });
    return {
      students: rows.filter((r) => r.student?.user.telegramId != null).length,
      parents: rows.reduce((n, r) => n + (r.student?.parents.length ?? 0), 0),
    };
  }

  async send(actorId: string, id: string, part: ExternalNoticePart): Promise<ExternalNoticeResult> {
    const { title, hasEssay, wasOpen } = await this.open(id, part);
    const rows = await this.prisma.externalResult.findMany({
      where: waitingFor(id, part),
      select: { id: true, notifiedAt: true, student: { select: studentSelect } },
    });
    const now = new Date();
    let students = 0;
    let parents = 0;
    let claimed = 0;
    for (const r of rows) {
      // Avval band qilinadi, keyin yuboriladi: tugma ikki marta (yoki ikki xodim) bossa ham xabar bitta boradi.
      // Umumiy natija test qismini ham o'z ichiga oladi: unga alohida xabar kerak emas
      const { count } = await this.prisma.externalResult.updateMany({
        where: { id: r.id, ...waitingFor(id, part) },
        data: part === "TEST" ? { notifiedAt: now } : { essayNotifiedAt: now, notifiedAt: r.notifiedAt ?? now },
      });
      if (!count || !r.student) continue;
      claimed++;
      try {
        const sent = await this.deliver(r.id, r.student, part, title, hasEssay);
        students += sent.students;
        parents += sent.parents;
      } catch (e) {
        // Navbatga qo'yilmadi: band qilish bekor bo'ladi, ustoz qayta bosganda shu yerdan davom etadi
        await this.prisma.externalResult.update({
          where: { id: r.id },
          data: part === "TEST" ? { notifiedAt: null } : { essayNotifiedAt: null, notifiedAt: r.notifiedAt },
        });
        throw e;
      }
    }
    if (claimed) await this.prisma.externalTest.update({ where: { id }, data: { notifiedAt: now } });
    // Ustozning ovozli izohlari yozma ish natijasidan keyin boradi
    if (part === "ESSAY") await this.voices.sendPublished(id);
    await this.prisma.auditLog.create({
      data: { actorId, action: "external.notify", entity: "ExternalTest", entityId: id, meta: { part, students, parents } },
    });
    return { students, parents, already: wasOpen && !claimed };
  }

  /** Natija xabardan OLDIN ochiladi: o'quvchi havolani bosganda natija tayyor turishi kerak */
  private async open(id: string, part: ExternalNoticePart) {
    const t = await this.prisma.externalTest.findUnique({ where: { id }, select: { title: true, publishedAt: true, essayPublishedAt: true, rasch: true } });
    if (!t) throw new NotFoundException("Test topilmadi");
    if (part === "ESSAY" && !(await this.prisma.externalResult.count({ where: { testId: id, essayScore: { not: null } } })))
      throw new BadRequestException("Hali birorta yozma ish baholanmagan");
    const wasOpen = !!(part === "TEST" ? t.publishedAt : t.essayPublishedAt);
    if (!wasOpen) {
      const now = new Date();
      await this.prisma.externalTest.update({
        where: { id },
        data: part === "TEST" ? { publishedAt: now } : { publishedAt: t.publishedAt ?? now, essayPublishedAt: now },
      });
    }
    return { title: esc(t.title), hasEssay: t.rasch !== null, wasOpen };
  }

  private async deliver(resultId: string, s: Student, part: ExternalNoticePart, title: string, hasEssay: boolean) {
    if (s.user.isBlocked) return { students: 0, parents: 0 };
    const text = texts(part, title, esc(fullName(s.user)), hasEssay);
    const toStudent = s.user.telegramId !== null;
    if (toStudent) await this.notify.sendApp(s.user.telegramId, text.student, `/external/${resultId}`, "Natijani koʻrish");
    for (const p of s.parents) await this.notify.sendApp(p.parent.telegramId, text.parent, "/", "Ilovani ochish");
    return { students: toStudent ? 1 : 0, parents: s.parents.length };
  }
}
