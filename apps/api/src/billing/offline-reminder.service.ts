import { ConflictException, Injectable } from "@nestjs/common";
import type { Prisma } from "@onatili/db";
import {
  canRemindRest,
  currentMonth,
  formatCard,
  formatSum,
  monthLabel,
  monthOfYmd,
  periodLabel,
  restTotal,
  shortDate,
  type OfflineLedgerRow,
} from "@onatili/shared";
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
    // Va'da bergan o'quvchiga va'da kunigacha eslatma bormaydi
    const rows = new Map(l.rows.filter((r) => canRemindRest(r) && (!studentIds || studentIds.includes(r.studentId))).map((r) => [r.studentId, r]));
    if (!rows.size) throw new ConflictException("Eslatma yuboriladigan qarzdor yoʻq");
    // Cheki ustozda tasdiq kutayotgan o'quvchiga ham bormaydi: u pulini yuborgan
    const debtors = await this.prisma.studentProfile.findMany({
      where: { id: { in: [...rows.keys()] }, groupId, user: { payments: { none: { status: "PENDING", isGroupFee: true } } }, NOT: sentChatReceipt },
      select: debtorSelect,
    });
    if (!debtors.length) throw new ConflictException("Hammasining cheki tekshiruvda: avval kelgan cheklarni koʻrib chiqing");
    const markId = await this.claim(actorId, groupId, month);
    const card = await this.cardText();
    let messages = 0;
    let students = 0;
    for (const s of debtors) {
      const row = rows.get(s.id);
      const sent = row ? await this.sendOne(actorId, s, row, month, card) : 0;
      messages += sent;
      if (sent) students++;
    }
    await this.prisma.auditLog.update({ where: { id: markId }, data: { meta: { students, messages } } });
    return { students, messages };
  }

  /** Eslatma belgisi yuborishdan OLDIN, guruh qulfi ostida yoziladi: ikki xodim bir vaqtda bossa ham, oy almashsa ham bir marta ketadi */
  private claim(actorId: string, groupId: string, month: string): Promise<string> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`remind:${groupId}`}))`;
      const since = new Date(Date.now() - REMIND_COOLDOWN_MS);
      const recent = await tx.auditLog.count({ where: { action: "offline.remind", entityId: { startsWith: `${groupId}:` }, createdAt: { gt: since } } });
      if (recent) throw new ConflictException("Bu guruhga eslatma yaqinda yuborilgan. Ertaga qayta yuborish mumkin.");
      const mark = { actorId, action: "offline.remind", entity: "Group", entityId: `${groupId}:${month}`, createdAt: new Date() };
      return (await tx.auditLog.create({ data: mark })).id;
    });
  }

  /** Ustoz kiritgan karta bo'lsa, eslatmada ko'rsatamiz: kartaga o'tkazib to'lash mumkin */
  private async cardText() {
    const row = await this.prisma.appSetting.findUnique({ where: { key: "billing" } });
    const c = row?.value as { number?: string; holder?: string } | undefined;
    return c?.number && c.holder ? `\n💳 Kartaga: <code>${formatCard(c.number)}</code> (${esc(c.holder)}). Oʻtkazgandan keyin chekni ustozga koʻrsating.` : "";
  }

  private async sendOne(actorId: string, s: Debtor, row: OfflineLedgerRow, month: string, card: string): Promise<number> {
    const text = row.state === "PAID" ? this.restText(row, card) : this.debtText(row, card);
    // Telegram'i yo'q odamga xabar ketmaydi: «yuborildi» deb ham yozilmaydi
    const parents = s.parents.filter((p) => p.parent.telegramId !== null);
    const self = s.user.telegramId !== null;
    if (!parents.length && !self) return 0;
    for (const p of parents) await this.notify.send(p.parent.telegramId, `🔔 Assalomu alaykum! Farzandingiz <b>${esc(row.name)}</b>${text.parent}`);
    await this.notify.send(s.user.telegramId, `🔔 ${text.student}`);
    // Qarzdor bilan ishlash tarixiga: kimga yuborildi
    const note = parents.length
      ? `Ota-onaga (${parents.length})${self ? " va oʻquvchiga" : ""} eslatma yuborildi`
      : "Oʻquvchiga eslatma yuborildi (ota-ona ulanmagan)";
    await this.prisma.paymentFollowUp.create({ data: { studentId: s.id, month, kind: "BOT", note, createdById: actorId } });
    return parents.length + Number(self);
  }

  /** Muddati bor, lekin oyning bir qismi to'lanmagan: faqat qolgan summa so'raladi */
  private restText(row: OfflineLedgerRow, card: string) {
    const open = row.partials.filter((x) => x.confirmed);
    const what = `${open.map((x) => periodLabel(x.start, x.end)).join(", ")} davri uchun yana <b>${formatSum(restTotal(open))} soʻm</b> qoldi`;
    return { parent: `ning ${what}. Iltimos, qolganini toʻlab qoʻying.${card}`, student: `Toʻlovingizning ${what}. Iltimos, qolganini toʻlab qoʻying.${card}` };
  }

  private debtText(row: OfflineLedgerRow, card: string) {
    const fee = row.feeUzs ? ` (${formatSum(row.feeUzs)} soʻm)` : "";
    // Oldingi oydan qolgani alohida aytiladi: ilovadagi va paneldagi son bilan bir xil
    const left = restTotal(row.partials);
    const also = left ? ` Bundan tashqari, oldingi oydan yana ${formatSum(left)} soʻm qolgan.` : "";
    // Oxirgi to'langan davr tugagan bo'lsa, aynan shuni yozamiz ("05.12 da tugagan"); hech to'lamagan (yoki tanaffusdan qaytgan) bo'lsa,
    // to'lanmagan birinchi oy nomi: 2-yanvardagi eslatma dekabrdan boshlagan o'quvchidan yanvar pulini so'ramasin
    const restarted = !!row.coveredUntil && !!row.startedOn && row.startedOn > row.coveredUntil;
    const until = row.coveredUntil && !restarted ? shortDate(row.coveredUntil) : null;
    const month = monthOfYmd(row.nextPeriodStart);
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
