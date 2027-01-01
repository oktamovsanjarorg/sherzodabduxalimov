import { finishedWhere } from "../billing/finished";
import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import { STAFF_ROLES, type ChatListQuery, type ChatThread } from "@onatili/shared";
import { AbsenceService } from "../absence/absence.service";
import { fullName } from "../advisor/facts";
import { ENV, type Env } from "../config/env";
import { downloadTelegramFile } from "../notify/telegram";
import { PrismaService } from "../prisma/prisma.service";
import { activityFor } from "./chat-activity";
import { chatList } from "./chat-list";
import { searchPeople } from "./chat-people";
import { ChatService, type ChatMedia } from "./chat.service";

/** Bot yuboradigan xabar: matn yoki media (file_id), Reply bo'lsa — qaysi xabarga */
export interface BotInboxBody {
  telegramId: number;
  messageId: number;
  text?: string | null;
  media?: ChatMedia | null;
  /** Rasm: oddiy yoki fayl qilib yuborilgan */
  image?: boolean;
  /** Bir nechta rasm birdan yuborilgan (albom): hammasida bir xil */
  albumId?: string | null;
  replyTo?: number | null;
  /** Stiker, dumaloq video va h.k.: saqlanmaydi */
  unsupported?: boolean;
}

export type BotInboxReply =
  /** sent: xodim javobi yetkazildi; ack/ok: ota-ona xabari ustozga ketdi (ack — «yetkazildi» deyish kerak) */
  | { status: "sent"; name: string }
  | { /** «Nega kelmadi?»ga yozgan javobi */ status: "reason"; text: string }
  | { status: "ack" | "ok" | "skip" | "unsupported" | "gone" };

const MIME: Record<string, string> = { photo: "image/jpeg", voice: "audio/ogg", audio: "audio/mpeg", video: "video/mp4", document: "application/octet-stream" };

@Injectable()
export class ChatInboxService {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
    private readonly chat: ChatService,
    private readonly absence: AbsenceService,
  ) {}

  /** Botga kelgan har qanday xabar (boshqa ishlovchilar olmagani): ota-ona/o'quvchi xabari yoki ustozning Reply'i */
  async fromBot(b: BotInboxBody): Promise<BotInboxReply> {
    const user = await this.prisma.user.findUnique({ where: { telegramId: BigInt(b.telegramId) }, select: { id: true, role: true, isBlocked: true } });
    if (!user) return { status: "skip" };
    const copy = { fromChatId: String(b.telegramId), messageId: b.messageId };
    if (STAFF_ROLES.includes(user.role)) {
      if (!b.replyTo) return { status: "skip" };
      const notice = await this.prisma.staffNotice.findFirst({
        where: { kind: "msg", chatId: BigInt(b.telegramId), messageId: b.replyTo },
        orderBy: { createdAt: "desc" },
      });
      if (!notice) return { status: "skip" };
      if (b.unsupported) return { status: "unsupported" };
      const src = await this.prisma.chatMessage.findUnique({ where: { id: notice.refId }, select: { userId: true } });
      if (!src) return { status: "gone" };
      const r = await this.chat.reply(user.id, src.userId, { text: b.text, media: b.media, copy }, "bot");
      return { status: "sent", name: r.name };
    }
    if (user.isBlocked) return { status: "skip" };
    if (b.unsupported) return { status: "unsupported" };
    if (!b.text?.trim() && !b.media) return { status: "skip" };
    if (b.text && !b.media) {
      const reason = await this.absence.takeText(b.telegramId, user.id, b.text);
      if (reason?.status === "saved") return { status: "reason", text: reason.text };
    }
    const receipt = !!b.media && (b.media.kind === "photo" || !!b.image) && (await this.paysForGroup(user.id));
    const r = await this.chat.receive(user.id, { text: b.text, media: b.media, copy, receipt, albumId: b.albumId }, "bot");
    return { status: r.ack ? "ack" : "ok" };
  }

  /** Rasmi chek bo'lishi mumkin: ota-ona yoki guruhda o'qiydigan o'quvchi. Online o'quvchi chekni ilovadan yuboradi */
  private async paysForGroup(userId: string) {
    const where = {
      id: userId,
      OR: [{ parentLinks: { some: { status: { not: "REJECTED" as const } } } }, { student: { OR: [{ group: { isActive: true } }, finishedWhere] } }],
    };
    return (await this.prisma.user.count({ where })) > 0;
  }

  /** Admin: suhbatlar ro'yxati (chat-list.ts) */
  threads(query: ChatListQuery) {
    return chatList(this.prisma, query);
  }

  /** «Yangi xabar»: istalgan odamni topish */
  people(q: string) {
    return searchPeople(this.prisma, q);
  }

  async thread(userId: string, withMoney: boolean): Promise<ChatThread> {
    const who = await this.chat.describe(userId);
    return {
      user: {
        id: who.id,
        name: who.name,
        role: who.role,
        username: who.username,
        phone: who.phone,
        reachable: who.telegramId !== null,
        students: who.students,
      },
      // Yozishma + ilovadagi faollik (esse, test, dars, to'lov) bitta vaqt chizig'ida, Telegram kabi
      messages: [...(await this.chat.messages(userId, true)), ...(await activityFor(this.prisma, userId, withMoney))]
        .sort((x, y) => x.createdAt.localeCompare(y.createdAt))
        .slice(-400),
    };
  }

  /** Xabardagi media (Telegram'dan). ownerId berilsa: faqat o'z suhbatidagisi */
  async media(id: string, ownerId?: string) {
    const m = await this.prisma.chatMessage.findUnique({ where: { id }, select: { userId: true, mediaKind: true, mediaFileId: true } });
    if (!m?.mediaFileId || (ownerId && m.userId !== ownerId)) throw new NotFoundException("Fayl topilmadi");
    const data = await downloadTelegramFile(this.env.BOT_TOKEN, m.mediaFileId).catch(() => null);
    if (!data) throw new NotFoundException("Faylni Telegramʼdan olib boʻlmadi (20 MB dan katta boʻlishi mumkin)");
    return { mime: MIME[m.mediaKind ?? ""] ?? "application/octet-stream", data };
  }

  /** Ota-ona/o'quvchi: kimga yozayotgani (Mini App sarlavhasi uchun) */
  async teacherName() {
    const t = await this.prisma.user.findFirst({
      where: { role: "TEACHER", isBlocked: false },
      orderBy: { createdAt: "asc" },
      select: { firstName: true, lastName: true },
    });
    return t ? fullName(t) : "Ustoz";
  }
}
