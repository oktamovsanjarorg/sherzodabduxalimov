import { ConflictException, Injectable } from "@nestjs/common";
import type { Prisma } from "@onatili/db";
import { currentMonth, formatCard, formatSum, monthLabel, shortDate, type OfflineLedgerRow } from "@onatili/shared";
import { NotifyService } from "../notify/notify.service";
import { esc } from "../notify/telegram";
import { PrismaService } from "../prisma/prisma.service";
import { OfflineBillingService } from "./offline.service";

/** Bir guruh uchun eslatmalar orasidagi eng kam vaqt: ota-onalarni bezovta qilmaslik uchun */
const REMIND_COOLDOWN_MS = 20 * 3600_000;

const debtorSelect = {
  id: true,
  user: { select: { telegramId: true } },
  parents: { where: { status: "APPROVED" as const }, select: { parent: { select: { telegramId: true } } } },
};
type Debtor = Prisma.StudentProfileGetPayload<{ select: typeof debtorSelect }>;

/** Qarzdorlarga bot orqali eslatma: faqat bugungi holati «Qarzdor» bo'lganlarga (yangi, muhlatdagi va bepul o'quvchiga bormaydi) */
@Injectable()
export class OfflineReminderService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notify: NotifyService,
    private readonly offline: OfflineBillingService,
  ) {}

  async remind(actorId: string, groupId: string, studentIds?: string[]) {
    const month = currentMonth();
    const l = await this.offline.ledger(groupId, month);
    if (l.lastReminderAt && Date.now() - new Date(l.lastReminderAt).getTime() < REMIND_COOLDOWN_MS)
      throw new ConflictException("Bu guruhga eslatma yaqinda yuborilgan. Ertaga qayta yuborish mumkin.");
    const rows = new Map(l.rows.filter((r) => r.state === "DEBTOR" && (!studentIds || studentIds.includes(r.studentId))).map((r) => [r.studentId, r]));
    if (!rows.size) throw new ConflictException("Qarzdor yo'q");
    const debtors = await this.prisma.studentProfile.findMany({ where: { id: { in: [...rows.keys()] }, groupId }, select: debtorSelect });
    const card = await this.cardText();
    let messages = 0;
    for (const s of debtors) {
      const row = rows.get(s.id);
      if (row) messages += await this.sendOne(actorId, s, row, month, card);
    }
    await this.prisma.auditLog.create({
      data: { actorId, action: "offline.remind", entity: "Group", entityId: `${groupId}:${month}`, meta: { students: debtors.length, messages } },
    });
    return { students: debtors.length, messages };
  }

  /** Ustoz kiritgan karta bo'lsa, eslatmada ko'rsatamiz: kartaga o'tkazib to'lash mumkin */
  private async cardText() {
    const row = await this.prisma.appSetting.findUnique({ where: { key: "billing" } });
    const c = row?.value as { number?: string; holder?: string } | undefined;
    return c?.number && c.holder ? `\n💳 Kartaga: <code>${formatCard(c.number)}</code> (${esc(c.holder)}). O'tkazgandan keyin chekni ustozga ko'rsating.` : "";
  }

  private async sendOne(actorId: string, s: Debtor, row: OfflineLedgerRow, month: string, card: string): Promise<number> {
    const fee = row.feeUzs ? ` (${formatSum(row.feeUzs)} so'm)` : "";
    // Oxirgi to'langan davr tugagan bo'lsa, aynan shuni yozamiz ("05.12 da tugagan"); hech to'lamagan bo'lsa, oy nomi
    const until = row.coveredUntil && shortDate(row.coveredUntil);
    const how = `Iltimos, keyingi darsda${card ? " yoki kartaga" : ""} to'lovni amalga oshiring.${card}`;
    const toParent = until
      ? `ning to'lov muddati ${until} da tugagan${fee}. Iltimos, to'lovni amalga oshiring.${card}`
      : `ning ${monthLabel(month)} oyi uchun to'lovi${fee} hali qabul qilinmagan. Iltimos, to'lovni amalga oshiring.${card}`;
    for (const p of s.parents) await this.notify.send(p.parent.telegramId, `🔔 Assalomu alaykum! Farzandingiz <b>${esc(row.name)}</b>${toParent}`);
    await this.notify.send(
      s.user.telegramId,
      until ? `🔔 To'lov muddatingiz ${until} da tugagan${fee}. ${how}` : `🔔 ${monthLabel(month)} oyi uchun to'lov${fee} hali qabul qilinmagan. ${how}`,
    );
    // Qarzdor bilan ishlash tarixiga: kimga yuborildi
    const note = s.parents.length ? `Ota-onaga (${s.parents.length}) va o'quvchiga eslatma yuborildi` : "O'quvchiga eslatma yuborildi (ota-ona ulanmagan)";
    await this.prisma.paymentFollowUp.create({ data: { studentId: s.id, month, kind: "BOT", note, createdById: actorId } });
    return s.parents.length + 1;
  }
}
