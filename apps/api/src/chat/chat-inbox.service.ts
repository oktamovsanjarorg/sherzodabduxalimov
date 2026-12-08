import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import { STAFF_ROLES, type ChatThread, type ChatThreadRow } from "@onatili/shared";
import { fullName } from "../advisor/facts";
import { ENV, type Env } from "../config/env";
import { downloadTelegramFile } from "../notify/telegram";
import { PrismaService } from "../prisma/prisma.service";
import { ChatService, previewOf, type ChatMedia } from "./chat.service";

/** Bot yuboradigan xabar: matn yoki media (file_id), Reply bo'lsa — qaysi xabarga */
export interface BotInboxBody {
  telegramId: number;
  messageId: number;
  text?: string | null;
  media?: ChatMedia | null;
  replyTo?: number | null;
  /** Stiker, dumaloq video va h.k.: saqlanmaydi */
  unsupported?: boolean;
}

export type BotInboxReply =
  /** sent: xodim javobi yetkazildi; ack/ok: ota-ona xabari ustozga ketdi (ack — «yetkazildi» deyish kerak) */
  { status: "sent"; name: string } | { status: "ack" | "ok" | "skip" | "unsupported" | "gone" };

const MIME: Record<string, string> = { photo: "image/jpeg", voice: "audio/ogg", audio: "audio/mpeg", video: "video/mp4", document: "application/octet-stream" };

@Injectable()
export class ChatInboxService {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
    private readonly chat: ChatService,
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
    const r = await this.chat.receive(user.id, { text: b.text, media: b.media, copy }, "bot");
    return { status: r.ack ? "ack" : "ok" };
  }

  /** Admin: suhbatlar, javob kutayotganlari birinchi */
  async threads(q?: string): Promise<ChatThreadRow[]> {
    const groups = await this.prisma.chatMessage.groupBy({ by: ["userId"], _max: { createdAt: true }, orderBy: { _max: { createdAt: "desc" } }, take: 300 });
    const ids = groups.map((g) => g.userId);
    const [waiting, lasts] = await Promise.all([
      this.prisma.chatMessage.groupBy({ by: ["userId"], where: { userId: { in: ids }, direction: "IN", handledAt: null }, _count: true }),
      this.prisma.chatMessage.findMany({ where: { userId: { in: ids } }, orderBy: { createdAt: "desc" }, distinct: ["userId"] }),
    ]);
    const rows = await Promise.all(
      lasts.map(async (m): Promise<ChatThreadRow> => {
        const who = await this.chat.describe(m.userId);
        return {
          userId: m.userId,
          name: who.name,
          role: who.role,
          about: who.about,
          lastText: previewOf(m).slice(0, 140),
          lastAt: m.createdAt.toISOString(),
          lastDirection: m.direction,
          waiting: waiting.find((w) => w.userId === m.userId)?._count ?? 0,
        };
      }),
    );
    const needle = q?.trim().toLowerCase();
    return rows
      .filter((r) => !needle || `${r.name} ${r.about ?? ""}`.toLowerCase().includes(needle))
      .sort((a, b) => Number(b.waiting > 0) - Number(a.waiting > 0) || b.lastAt.localeCompare(a.lastAt));
  }

  async thread(userId: string): Promise<ChatThread> {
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
      messages: await this.chat.messages(userId, true),
    };
  }

  /** Xabardagi media (Telegram'dan). ownerId berilsa: faqat o'z suhbatidagisi */
  async media(id: string, ownerId?: string) {
    const m = await this.prisma.chatMessage.findUnique({ where: { id }, select: { userId: true, mediaKind: true, mediaFileId: true } });
    if (!m?.mediaFileId || (ownerId && m.userId !== ownerId)) throw new NotFoundException("Fayl topilmadi");
    const data = await downloadTelegramFile(this.env.BOT_TOKEN, m.mediaFileId).catch(() => null);
    if (!data) throw new NotFoundException("Faylni Telegram'dan olib bo'lmadi (20 MB dan katta bo'lishi mumkin)");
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
