import { ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma } from "@onatili/db";
import {
  type ChatReceiptStatus,
  type ChatReceiptView,
  defaultPeriodEnd,
  monthOfYmd,
  monthTitle,
  type ReceiptDue,
  type ReceiptLine,
  type ReceiptStudent,
  senderNote,
  tashkentToday,
} from "@onatili/shared";
import { ChatInboxService } from "../chat/chat-inbox.service";
import { describeMany } from "../chat/chat-people";
import { fullName } from "../common/full-name";
import { PrismaService } from "../prisma/prisma.service";
import { chatReceiptKey, paidByReceipt } from "./chat-receipt-link";
import { finishedWhere } from "./finished";
import { OfflineMarkService } from "./offline-mark.service";
import { OfflineRestService } from "./offline-rest.service";
import { OfflineBillingService } from "./offline.service";

const NAME = { firstName: true, lastName: true } as const;
const include = {
  message: { select: { id: true, userId: true, text: true, createdAt: true, albumId: true } },
  reviewedBy: { select: NAME },
} satisfies Prisma.ChatReceiptInclude;
type Receipt = Prisma.ChatReceiptGetPayload<{ include: typeof include }>;
type Tx = Prisma.TransactionClient;
/** Tarixda oxirgi shunchasi */
const HISTORY = 50;
const NOTE = "Chek (botdan)";

/**
 * Botga yuborilgan chek rasmi (`ChatReceipt`, xabar kelganda chat.service.ts yaratadi). Ustoz kim uchun, qaysi oy va summani
 * belgilaydi: oddiy «To'ladi» yoki «Qolgani» yoziladi va chekka bog'lanadi. Bitta chek bir marta yoziladi.
 */
@Injectable()
export class ChatReceiptService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inbox: ChatInboxService,
    private readonly offline: OfflineBillingService,
    private readonly marks: OfflineMarkService,
    private readonly rest: OfflineRestService,
  ) {}

  /** Kutayotganlar eskisidan, tarix yangisidan boshlab */
  async list(status: ChatReceiptStatus): Promise<ChatReceiptView[]> {
    const rows = await this.prisma.chatReceipt.findMany({
      where: { status },
      orderBy: status === "PENDING" ? { createdAt: "asc" } : { reviewedAt: "desc" },
      take: HISTORY,
      include,
    });
    const people = await describeMany(this.prisma, [...new Set(rows.map((r) => r.message.userId))]);
    const students = new Map<string, ReceiptStudent[]>();
    if (status === "PENDING") for (const id of people.keys()) students.set(id, await this.studentsOf(id));
    const paid = status === "ACCEPTED" ? await this.paid(rows) : new Map<string, ChatReceiptView["payments"]>();
    const albums = await this.albums(rows);
    return rows.flatMap((r) => {
      const photos = albums.get(r.message.albumId ?? "") ?? [r.message];
      const who = people.get(r.message.userId);
      if (!who) return [];
      return {
        id: r.id,
        status: r.status,
        sentAt: r.message.createdAt.toISOString(),
        from: { userId: who.id, name: who.name, note: who.role === "PARENT" ? senderNote(who.note, who.students.length) : who.note },
        text: photos.map((m) => m.text).find(Boolean) ?? null,
        photos: photos.length,
        students: students.get(who.id) ?? [],
        payments: paid.get(chatReceiptKey(r.id)) ?? [],
        reviewedBy: r.reviewedBy && fullName(r.reviewedBy),
      };
    });
  }

  /** n: albomdagi nechanchi rasm (0 dan) */
  async image(id: string, n = 0) {
    const photo = (await this.photosOf(await this.find(id)))[n];
    if (!photo) throw new NotFoundException("Chek rasmi topilmadi");
    const f = await this.inbox.media(photo.id);
    // Fayl qilib yuborilgan rasm ham rasm bo'lib ochilsin
    return { data: f.data, mime: f.mime === "application/octet-stream" ? "image/jpeg" : f.mime };
  }

  /** «Pul tushdi». Birinchi pul va chekning «yozildi» belgisi bitta tranzaksiyada: ikki kishi bossa ham pul bir marta yoziladi */
  async accept(actorId: string, id: string, lines: ReceiptLine[]) {
    const r = await this.find(id);
    if (await this.done(r)) return { ok: true, already: true };
    const mine = await this.payers(r.message.userId);
    if (lines.some((l) => !mine.some((s) => s.id === l.studentId))) throw new ForbiddenException("Bu oʻquvchi chek yuborganning farzandi emas");
    await this.checkFree(lines);
    let written = 0;
    try {
      for (const l of lines) {
        await this.write(actorId, r, l, written ? undefined : (tx) => this.claim(tx, r.id, actorId));
        written++;
      }
    } catch (e) {
      // Ikkinchi farzandda xato: birinchisi ham olinadi, chek yana kutadi (reopenChatReceipt)
      if (written) await this.marks.removeReceipt(actorId, chatReceiptKey(r.id));
      else if (await this.done(await this.find(id))) return { ok: true, already: true };
      throw e;
    }
    const photos = (await this.photosOf(r)).map((m) => m.id);
    await this.prisma.chatMessage.updateMany({ where: { id: { in: photos }, handledAt: null }, data: { handledAt: new Date() } });
    return { ok: true, already: false };
  }

  /** Yozilgan pulni qaytarish: chek yana kutayotganlar ichida */
  async undo(actorId: string, id: string) {
    await this.find(id);
    if (!(await this.marks.removeReceipt(actorId, chatReceiptKey(id)))) throw new ConflictException("Bu chekdan yozilgan toʻlov topilmadi");
    return { ok: true };
  }

  /** «Bu chek emas»: ro'yxatdan chiqadi, xabar Xabarlarda qoladi. back: qaytarish */
  async dismiss(actorId: string, id: string, back: boolean) {
    const [from, to] = back ? (["DISMISSED", "PENDING"] as const) : (["PENDING", "DISMISSED"] as const);
    const review = back ? { reviewedById: null, reviewedAt: null } : { reviewedById: actorId, reviewedAt: new Date() };
    const { count } = await this.prisma.chatReceipt.updateMany({ where: { id, status: from }, data: { status: to, ...review } });
    if (!count && (await this.find(id)).status !== to) throw new ConflictException("Bu chekdan toʻlov yozilgan. Sahifani yangilang");
    return { ok: true };
  }

  /** Hech narsa yozilmasidan oldin: ikkinchi farzandda to'xtasa, birinchisiga «qabul qilindi» xabari bekorga ketadi */
  private async checkFree(lines: ReceiptLine[]) {
    const taken = await this.prisma.offlinePayment.findFirst({
      where: { OR: lines.filter((l) => l.kind === "PERIOD").map((l) => ({ studentId: l.studentId, month: monthOfYmd(l.start) })) },
      select: { month: true, student: { select: { user: { select: NAME } } } },
    });
    if (taken) throw new ConflictException(`${fullName(taken.student.user)}: ${monthTitle(taken.month)} uchun toʻlov allaqachon yozilgan`);
  }

  private write(actorId: string, r: Receipt, l: ReceiptLine, guard?: (tx: Tx) => Promise<void>) {
    const receiptKey = chatReceiptKey(r.id);
    // Pul chek yuborilgan kuni o'tkazilgan: ustoz keyin ko'rsa ham «kechikdi» bo'lmasin
    const d = { studentId: l.studentId, amountUzs: l.amountUzs, paidOn: tashkentToday(r.message.createdAt.getTime()), note: NOTE, receiptKey };
    if (l.kind === "REST") return this.rest.pay(actorId, { ...d, month: l.month, key: `${receiptKey}:${l.studentId}` }, guard);
    return this.marks.mark(actorId, { ...d, periodStart: l.start, periodEnd: l.end }, { onlyNew: true, guard });
  }

  private async claim(tx: Tx, id: string, actorId: string) {
    const { count } = await tx.chatReceipt.updateMany({
      where: { id, status: "PENDING" },
      data: { status: "ACCEPTED", reviewedById: actorId, reviewedAt: new Date() },
    });
    if (!count) throw new ConflictException("Bu chekni hozirgina boshqa odam koʻrib chiqdi. Sahifani yangilang");
  }

  /** Allaqachon yozilganmi. To'lovi Korzinkadan tiklangan bo'lsa ham chek qayta yozilmaydi */
  private async done(r: Receipt): Promise<boolean> {
    if (r.status === "ACCEPTED") return true;
    if (!(await this.prisma.offlinePayment.count({ where: paidByReceipt(chatReceiptKey(r.id)) }))) return false;
    await this.prisma.chatReceipt.update({ where: { id: r.id }, data: { status: "ACCEPTED" } });
    return true;
  }

  private async photosOf(r: Receipt) {
    return (await this.albums([r])).get(r.message.albumId ?? "") ?? [r.message];
  }

  /** Albom qilib yuborilgan cheklarning hamma rasmi, kelgan tartibida */
  private async albums(rows: Receipt[]) {
    const ids = rows.flatMap((r) => (r.message.albumId ? [r.message.albumId] : []));
    const list = ids.length
      ? await this.prisma.chatMessage.findMany({
          where: { albumId: { in: ids } },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          select: { id: true, text: true, albumId: true },
        })
      : [];
    const out = new Map<string, typeof list>();
    for (const m of list) out.set(m.albumId ?? "", [...(out.get(m.albumId ?? "") ?? []), m]);
    return out;
  }

  private async find(id: string): Promise<Receipt> {
    const r = await this.prisma.chatReceipt.findUnique({ where: { id }, include });
    if (!r) throw new NotFoundException("Chek topilmadi");
    return r;
  }

  /** Kim uchun to'lashi mumkin: o'zi yoki tasdiqlangan farzandlari, faol guruhda o'qiydigani */
  private payers(userId: string) {
    return this.prisma.studentProfile.findMany({
      where: {
        // Arxivdagi (ketgan) o'quvchi ham: o'qigan davri uchun pul keyin kelishi mumkin
        AND: [{ OR: [{ group: { isActive: true } }, finishedWhere] }, { OR: [{ userId }, { parents: { some: { parentId: userId, status: "APPROVED" } } }] }],
      },
      select: { id: true, user: { select: NAME }, group: { select: { name: true } } },
      orderBy: { user: { firstName: "asc" } },
    });
  }

  private async studentsOf(userId: string): Promise<ReceiptStudent[]> {
    const list = await this.payers(userId);
    return Promise.all(
      list.map(async (s) => {
        const n = await this.offline.nextPeriod(s.id);
        const rest = n.partials
          .filter((x) => x.confirmed)
          .map((x): ReceiptDue => ({ kind: "REST", month: x.month, start: x.start, end: x.end, amountUzs: x.restUzs }));
        const start = n.nextPeriodStart;
        const next: ReceiptDue = { kind: "PERIOD", month: monthOfYmd(start), start, end: defaultPeriodEnd(start), amountUzs: n.feeUzs || null };
        return {
          studentId: s.id,
          name: fullName(s.user),
          firstName: s.user.firstName,
          groupName: s.group?.name ?? "Arxivda",
          owes: rest.length > 0 || start <= n.today,
          dues: [...rest, next],
        };
      }),
    );
  }

  private async paid(rows: Receipt[]) {
    const keys = rows.map((r) => chatReceiptKey(r.id));
    const list = await this.prisma.offlinePayment.findMany({
      where: { OR: [{ receiptKey: { in: keys } }, { parts: { some: { receiptKey: { in: keys } } } }] },
      orderBy: { month: "asc" },
      select: {
        month: true,
        amountUzs: true,
        receiptKey: true,
        parts: { select: { receiptKey: true, amountUzs: true } },
        student: { select: { user: { select: NAME } } },
      },
    });
    const out = new Map<string, ChatReceiptView["payments"]>();
    for (const p of list)
      for (const x of p.parts.length ? p.parts : [p]) {
        if (x.receiptKey) out.set(x.receiptKey, [...(out.get(x.receiptKey) ?? []), { name: fullName(p.student.user), month: p.month, amountUzs: x.amountUzs }]);
      }
    return out;
  }
}
