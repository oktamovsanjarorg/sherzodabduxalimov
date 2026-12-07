import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { NotifyService } from "./notify.service";
import { resolvedCardHtml } from "./rich";
import { esc } from "./telegram";

/** Ustozga keladigan, hal qilinishi kerak bo'lgan karta turi */
export type NoticeKind = "st" | "pl" | "pay";

/** Telegram bot xabarini faqat 48 soat ichida o'chirish mumkin: zaxira bilan 47 soat */
const DELETE_WINDOW_MS = 47 * 3600_000;

/**
 * "Chatda faqat kutayotganlar qoladi": so'rov hal qilinganda (bot tugmasi yoki admin panel) hamma
 * ustozlardagi nusxasi o'chiriladi; 48 soatdan eski bo'lsa, o'chirib bo'lmaydi — bir qatorga qisqartiriladi.
 */
@Injectable()
export class StaffNoticeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notify: NotifyService,
  ) {}

  /** result: nima qilindi ("✅ Tasdiqlandi"); head: kim haqida edi (HTML), eski xabarni qisqartirish uchun */
  async clear(kind: NoticeKind, refId: string, result: string, head?: string) {
    const notices = await this.prisma.staffNotice.findMany({ where: { kind, refId } });
    if (!notices.length) return;
    const now = Date.now();
    const text = head ? `${head}\n${esc(result)}` : esc(result);
    await this.notify.addBulk(
      notices.map((n) => ({
        name: "send",
        data:
          now - n.createdAt.getTime() < DELETE_WINDOW_MS
            ? { chatId: String(n.chatId), text: "", deleteMessageId: n.messageId }
            : { chatId: String(n.chatId), text, editMessageId: n.messageId, extra: { rich: resolvedCardHtml(head ?? "", result) } },
      })),
    );
    await this.prisma.staffNotice.deleteMany({ where: { id: { in: notices.map((n) => n.id) } } });
  }
}
