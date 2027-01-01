import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import type { ChatMessage, Prisma } from "@onatili/db";
import { CHAT_MEDIA_KINDS, CHAT_MEDIA_LABELS, STAFF_ROLES, type ChatMediaKind, type ChatMessageView } from "@onatili/shared";
import { fullName } from "../advisor/facts";
import { NotifyService } from "../notify/notify.service";
import { esc } from "../notify/telegram";
import { PrismaService } from "../prisma/prisma.service";
import { describeMany } from "./chat-people";

export interface ChatMedia {
  kind: ChatMediaKind;
  fileId: string;
}
/** Xabar mazmuni. copy: Telegram'dagi asl xabar (media nusxalanadi) */
export interface ChatContent {
  text?: string | null;
  media?: ChatMedia | null;
  copy?: { fromChatId: string; messageId: number };
  /** Rasm chek bo'lishi mumkin: To'lovlarda ham ko'rsatiladi */
  receipt?: boolean;
  /** Telegram albomi: hamma rasmi bitta chek bo'ladi */
  albumId?: string | null;
}

/** Bir soatda shundan ko'p xabar yozilsa saqlanadi, lekin ustozga har biri alohida yuborilmaydi */
const HOURLY_LIMIT = 30;
/** Shu vaqt ichida yozgan bo'lsa «yetkazildi» qayta aytilmaydi */
const ACK_GAP_MS = 30 * 60_000;

/** Botning «ishlamadi» javoblari (bot/src): ustoz «Muammolar»da ko'rsin. Eski (o') va yangi (oʻ) yozuvdagi xabarlar ham */
const BOT_TROUBLE = /bo['ʻ]lmadi|Xatolik|eskirgan|noto['ʻ]g['ʻ]ri/i;

/** Belgi (emoji) bo'yicha qisqartirish: UTF-16 juftligi bo'linmaydi */
export const cut = (s: string, n: number) => {
  const chars = Array.from(s);
  return chars.length > n ? `${chars.slice(0, n).join("")}…` : s;
};

export const isMediaKind = (k: unknown): k is ChatMediaKind => typeof k === "string" && (CHAT_MEDIA_KINDS as readonly string[]).includes(k);

/** Ro'yxat va kartalarda xabarning qisqa ko'rinishi */
export const previewOf = (m: Pick<ChatMessage, "text" | "mediaKind" | "via">) =>
  (m.via === "system" ? "🤖 " : "") + (m.text?.trim() || (isMediaKind(m.mediaKind) ? CHAT_MEDIA_LABELS[m.mediaKind] : "Xabar"));

export function toView(m: ChatMessage & { author?: { firstName: string; lastName: string | null; role: string } | null }, staffView: boolean): ChatMessageView {
  const author = m.author ? (staffView ? fullName(m.author) : m.author.role === "TEACHER" ? "Ustoz" : "Ustoz yordamchisi") : null;
  return {
    id: m.id,
    direction: m.direction,
    text: m.text,
    mediaKind: isMediaKind(m.mediaKind) ? m.mediaKind : null,
    authorName: m.direction === "OUT" ? (author ?? "Ustoz") : null,
    via: m.via === "app" || m.via === "admin" || m.via === "system" ? m.via : "bot",
    problem: m.problem,
    createdAt: m.createdAt.toISOString(),
  };
}

/**
 * Yozishma: ota-ona yoki o'quvchidan kelgan xabar ustozlarga karta bo'lib boradi (kartaga Reply — javob),
 * ustoz javobi egasiga bot orqali yetadi. Hammasi ChatMessage'da saqlanadi: admin panel va Mini App shu yerdan o'qiydi.
 */
@Injectable()
export class ChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notify: NotifyService,
  ) {}

  /** Suhbat egasi kim: ota-ona (farzandlari bilan) yoki o'quvchi (guruhi bilan) */
  async describe(userId: string) {
    const u = (await describeMany(this.prisma, [userId])).get(userId);
    if (!u) throw new NotFoundException("Foydalanuvchi topilmadi");
    return u;
  }

  /**
   * Botdagi har bir jarayon (ustoz panelda «bot hisobidan» ko'rishi uchun): bot yuborgan xabar yoki odamning amali.
   * Xodimlarniki yozilmaydi. Javob kutmaydi (handledAt darhol)
   */
  async logSystem(telegramId: bigint | number | string, direction: "IN" | "OUT", text: string | null, media?: ChatMedia | null) {
    const user = await this.prisma.user.findUnique({ where: { telegramId: BigInt(telegramId) }, select: { id: true, role: true } });
    if (!user || STAFF_ROLES.includes(user.role) || (!text?.trim() && !media)) return { ok: false };
    await this.prisma.chatMessage.create({
      data: {
        userId: user.id,
        direction,
        text: text?.trim().slice(0, 4000) || null,
        mediaKind: media?.kind ?? null,
        mediaFileId: media?.fileId ?? null,
        via: "system",
        handledAt: new Date(),
        problem: direction === "OUT" && !!text && BOT_TROUBLE.test(text),
      },
    });
    return { ok: true };
  }

  /** Ota-ona yoki o'quvchidan kelgan xabar: saqlanadi va ustozlarga yuboriladi. ack: «yetkazildi» deyish kerakmi */
  async receive(userId: string, c: ChatContent, via: "bot" | "app") {
    const text = c.text?.trim().slice(0, 4000) || null;
    if (!text && !c.media) throw new BadRequestException("Xabar boʻsh");
    const hourAgo = new Date(Date.now() - 3600_000);
    const [recent, last] = await Promise.all([
      this.prisma.chatMessage.count({ where: { userId, direction: "IN", createdAt: { gte: hourAgo } } }),
      // «Yetkazildi» kanal bo'yicha: ilovadan yozgandan keyin botga yozsa ham botda tasdiq chiqsin
      this.prisma.chatMessage.findFirst({ where: { userId, direction: "IN", via }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
    ]);
    const data = { userId, direction: "IN" as const, text, mediaKind: c.media?.kind ?? null, mediaFileId: c.media?.fileId ?? null, via };
    const msg = c.receipt ? await this.saveReceipt(data, c.albumId) : await this.prisma.chatMessage.create({ data });
    if (recent < HOURLY_LIMIT) await this.alertTeachers(msg, c);
    return { id: msg.id, ack: !last || Date.now() - last.createdAt.getTime() > ACK_GAP_MS };
  }

  /** Chek rasmi. Albomning birinchi rasmi chekni ochadi, qolganlari shu chekka qo'shiladi (ustoz 18 ta emas, bitta qator ko'radi) */
  private saveReceipt(data: Prisma.ChatMessageUncheckedCreateInput, album?: string | null) {
    const albumId = album ? `${data.userId}:${album}` : null;
    return this.prisma.$transaction(async (tx) => {
      if (albumId) await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`album:${albumId}`}))`;
      const joins = albumId && (await tx.chatMessage.count({ where: { albumId } }));
      return tx.chatMessage.create({ data: { ...data, albumId, ...(joins ? {} : { receipt: { create: {} } }) } });
    });
  }

  /** Ustozlarga karta: kim yozdi + xabar. Media bo'lsa asl xabar nusxalanadi, ostida shu matn */
  private async alertTeachers(msg: ChatMessage, c: ChatContent) {
    const who = await this.describe(msg.userId);
    const role = who.role === "PARENT" ? "ota-ona" : "oʻquvchi";
    const head = `💬 <b>${esc(who.name)}</b> · ${role}${who.about ? `\n${esc(who.role === "PARENT" ? `Farzandi: ${who.about}` : `Guruh: ${who.about}`)}` : ""}`;
    const copy = c.media && c.copy ? { copy: c.copy } : {};
    // Media osti matni 1024 belgigacha: izoh HTML'gacha, belgi bo'yicha qisqartiriladi (aks holda emoji/&amp; bo'linib Telegram rad etadi)
    const body = msg.text ? `\n\n${esc(cut(msg.text, copy.copy ? 600 : 3000))}` : "";
    const foot = `\n\n<i>↩️ Javob berish: shu xabarga «Ответить/Reply» qiling${msg.via === "app" ? " · ilovadan yozilgan" : ""}</i>`;
    const teachers = await this.prisma.user.findMany({ where: { role: "TEACHER", isBlocked: false, telegramId: { not: null } }, select: { telegramId: true } });
    const text = `${head}${body}${foot}`;
    await Promise.all(teachers.map((t) => this.notify.sendChat(t.telegramId, text, copy, { kind: "msg", refId: msg.id }).catch(() => null)));
  }

  /** Xodim javobi: egasiga bot orqali boradi, kutayotgan xabarlar «javob berildi» bo'ladi */
  async reply(actorId: string, userId: string, c: ChatContent, via: "bot" | "admin") {
    const text = c.text?.trim().slice(0, 4000) || null;
    if (!text && !c.media) throw new BadRequestException("Javob boʻsh");
    const owner = await this.prisma.user.findUnique({ where: { id: userId }, select: { telegramId: true, firstName: true, lastName: true } });
    if (!owner) throw new NotFoundException("Foydalanuvchi topilmadi");
    if (owner.telegramId === null) throw new BadRequestException("Bu odam botga kirmagan: xabar yetib bormaydi");
    const actor = await this.prisma.user.findUnique({ where: { id: actorId }, select: { role: true } });
    const label = actor?.role === "TEACHER" ? "Ustoz javobi" : "Ustoz yordamchisi javobi";
    const [msg] = await this.prisma.$transaction([
      this.prisma.chatMessage.create({
        data: { userId, direction: "OUT", authorId: actorId, text, mediaKind: c.media?.kind ?? null, mediaFileId: c.media?.fileId ?? null, via },
      }),
      this.prisma.chatMessage.updateMany({ where: { userId, direction: "IN", handledAt: null }, data: { handledAt: new Date() } }),
    ]);
    const media = Boolean(c.media && c.copy);
    const html = `💬 <b>${label}</b>${text ? `\n\n${esc(cut(text, media ? 800 : 3500))}` : ""}\n\n<i>Javob yozish uchun shu yerga yozavering.</i>`;
    await this.notify.sendChat(owner.telegramId, html, media && c.copy ? { copy: c.copy } : {}, undefined, true);
    return { id: msg.id, name: fullName(owner) };
  }

  /** «Javob shart emas»: kutayotgan xabarlar ro'yxatdan tushadi */
  async markHandled(userId: string) {
    await this.prisma.chatMessage.updateMany({ where: { userId, direction: "IN", handledAt: null }, data: { handledAt: new Date() } });
    return { ok: true };
  }

  /** Javob kutayotgan suhbatlar soni */
  async waitingCount() {
    const g = await this.prisma.chatMessage.groupBy({ by: ["userId"], where: { direction: "IN", handledAt: null } });
    return g.length;
  }

  /** Suhbat xabarlari (eskisi birinchi) */
  async messages(userId: string, staffView: boolean, take = 200) {
    const rows = await this.prisma.chatMessage.findMany({
      // Ota-ona/o'quvchining o'ziga faqat yozishma: bot xabarlari ularda Telegram'da bor
      where: { userId, ...(staffView ? {} : { via: { not: "system" } }) },
      orderBy: { createdAt: "desc" },
      take,
      include: { author: { select: { firstName: true, lastName: true, role: true } } },
    });
    return rows.reverse().map((m) => toView(m, staffView));
  }
}
