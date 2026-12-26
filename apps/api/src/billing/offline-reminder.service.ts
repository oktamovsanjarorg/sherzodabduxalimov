import { ConflictException, Injectable } from "@nestjs/common";
import type { Prisma } from "@onatili/db";
import { canRemindRest, currentMonth, formatCard, formatSum, monthLabel, periodLabel, restTotal, shortDate, type OfflineLedgerRow } from "@onatili/shared";
import { NotifyService } from "../notify/notify.service";
import { esc } from "../notify/telegram";
import { PrismaService } from "../prisma/prisma.service";
import { sentChatReceipt } from "./chat-receipt-link";
import { OfflineBillingService } from "./offline.service";

/** Bir guruh uchun eslatmalar orasidagi eng kam vaqt: ota-onalarni bezovta qilmaslik uchun */
const REMIND_COOLDOWN_MS = 20 * 3600_000;

const debtorSelect = {
  id: true,
  user: { select: { telegramId: true } },
  parents: { where: { status: "APPROVED" as const }, select: { parent: { select: { telegramId: true } } } },
};
type Debtor = Prisma.StudentProfileGetPayload<{ select: typeof debtorSelect }>;

/** Qarzdorlarga bot orqali eslatma: bugungi holati «Qarzdor» bo'lganlarga va oyning qolgan puli kutilayotganlarga (yangi, muhlatdagi, bepul va va'da bergan o'quvchiga bormaydi) */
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
    // Va'da bergan o'quvchiga va'da kunigacha eslatma bormaydi
    const rows = new Map(l.rows.filter((r) => canRemindRest(r) && (!studentIds || studentIds.includes(r.studentId))).map((r) => [r.studentId, r]));
    if (!rows.size) throw new ConflictException("Eslatma yuboriladigan qarzdor yoʻq");
    // Cheki ustozda tasdiq kutayotgan o'quvchiga ham bormaydi: u pulini yuborgan
    const debtors = await this.prisma.studentProfile.findMany({
      where: { id: { in: [...rows.keys()] }, groupId, user: { payments: { none: { status: "PENDING", isGroupFee: true } } }, NOT: sentChatReceipt },
      select: debtorSelect,
    });
    if (!debtors.length) throw new ConflictException("Hammasining cheki tekshiruvda: avval kelgan cheklarni koʻrib chiqing");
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
    return c?.number && c.holder ? `\n💳 Kartaga: <code>${formatCard(c.number)}</code> (${esc(c.holder)}). Oʻtkazgandan keyin chekni ustozga koʻrsating.` : "";
  }

  private async sendOne(actorId: string, s: Debtor, row: OfflineLedgerRow, month: string, card: string): Promise<number> {
    const text = row.state === "PAID" ? this.restText(row, card) : this.debtText(row, month, card);
    for (const p of s.parents) await this.notify.send(p.parent.telegramId, `🔔 Assalomu alaykum! Farzandingiz <b>${esc(row.name)}</b>${text.parent}`);
    await this.notify.send(s.user.telegramId, `🔔 ${text.student}`);
    // Qarzdor bilan ishlash tarixiga: kimga yuborildi
    const note = s.parents.length ? `Ota-onaga (${s.parents.length}) va oʻquvchiga eslatma yuborildi` : "Oʻquvchiga eslatma yuborildi (ota-ona ulanmagan)";
    await this.prisma.paymentFollowUp.create({ data: { studentId: s.id, month, kind: "BOT", note, createdById: actorId } });
    return s.parents.length + 1;
  }

  /** Muddati bor, lekin oyning bir qismi to'lanmagan: faqat qolgan summa so'raladi */
  private restText(row: OfflineLedgerRow, card: string) {
    const open = row.partials.filter((x) => x.confirmed);
    const what = `${open.map((x) => periodLabel(x.start, x.end)).join(", ")} davri uchun yana <b>${formatSum(restTotal(open))} soʻm</b> qoldi`;
    return { parent: `ning ${what}. Iltimos, qolganini toʻlab qoʻying.${card}`, student: `Toʻlovingizning ${what}. Iltimos, qolganini toʻlab qoʻying.${card}` };
  }

  private debtText(row: OfflineLedgerRow, month: string, card: string) {
    const fee = row.feeUzs ? ` (${formatSum(row.feeUzs)} soʻm)` : "";
    // Oldingi oydan qolgani alohida aytiladi: ilovadagi va paneldagi son bilan bir xil
    const left = restTotal(row.partials);
    const also = left ? ` Bundan tashqari, oldingi oydan yana ${formatSum(left)} soʻm qolgan.` : "";
    // Oxirgi to'langan davr tugagan bo'lsa, aynan shuni yozamiz ("05.12 da tugagan"); hech to'lamagan bo'lsa, oy nomi
    const until = row.coveredUntil && shortDate(row.coveredUntil);
    const how = `Iltimos, keyingi darsda${card ? " yoki kartaga" : ""} toʻlovni amalga oshiring.${card}`;
    return {
      parent: until
        ? `ning toʻlov muddati ${until} da tugagan${fee}.${also} Iltimos, toʻlovni amalga oshiring.${card}`
        : `ning ${monthLabel(month)} oyi uchun toʻlovi${fee} hali qabul qilinmagan.${also} Iltimos, toʻlovni amalga oshiring.${card}`,
      student: until
        ? `Toʻlov muddatingiz ${until} da tugagan${fee}.${also} ${how}`
        : `${monthLabel(month)} oyi uchun toʻlov${fee} hali qabul qilinmagan.${also} ${how}`,
    };
  }
}
