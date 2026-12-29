import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@onatili/db";
import { addDays, currentMonth, EXPENSE_LABELS, expenseDayIn, type ExpenseInput, formatSum, monthOfYmd, tashkentToday } from "@onatili/shared";
import { PrismaService } from "../prisma/prisma.service";
import { TrashService } from "../trash/trash.service";
import { planOf } from "./expense-rows";

const dateCol = (ymd: string) => new Date(`${ymd}T00:00:00Z`);
/** Summasi o'zgargan har oylik chiqimning davomi: eski bo'lagi shu kalit bilan topiladi */
const nextKey = (id: string) => `next:${id}`;

/** Chiqim yozish, o'zgartirish, to'xtatish. O'qish — expense-rows.ts */
@Injectable()
export class ExpenseService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly trash: TrashService,
  ) {}

  private data(b: ExpenseInput) {
    return {
      date: dateCol(b.date),
      category: b.category,
      amount: b.amount,
      currency: b.currency,
      provider: b.category === "AI" ? (b.provider ?? null) : null,
      note: b.note || null,
      repeats: b.repeats,
    };
  }

  async add(userId: string, b: ExpenseInput) {
    try {
      await this.prisma.expense.create({ data: { ...this.data(b), clientKey: b.key ?? null, createdById: userId } });
    } catch (e) {
      // Shu oynadan allaqachon yozilgan: ikki marta bosilgan yoki tarmoq qayta yuborgan
      if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")) throw e;
    }
    return { ok: true };
  }

  /**
   * Har oylik chiqim o'zgarsa yangi summa shu oydan kuchga kiradi, o'tgan oylar hisoboti o'zgarmaydi: eskisi o'tgan oyda yopiladi,
   * shu oydan yangisi ochiladi. Shu oyda boshlangani yoki to'xtatilgani joyida tuzatiladi.
   */
  async update(id: string, userId: string, b: ExpenseInput) {
    await this.prisma.$transaction((tx) => this.change(tx, id, userId, b));
    return { ok: true };
  }

  private async change(tx: Prisma.TransactionClient, id: string, userId: string, b: ExpenseInput): Promise<void> {
    await tx.$queryRaw`SELECT id FROM "Expense" WHERE id = ${id} FOR UPDATE`;
    const e = await tx.expense.findUnique({ where: { id } });
    if (!e) throw new NotFoundException("Chiqim topilmadi");
    const month = currentMonth();
    const old = planOf(e);
    // Saqlash ikki marta keldi yoki eski oynadan bosildi: summa allaqachon almashgan. O'zgarish davomiga yoziladi, o'tgan oylar qoladi
    const next = old.until && b.date > old.until ? await tx.expense.findUnique({ where: { clientKey: nextKey(id) }, select: { id: true } }) : null;
    if (next) return this.change(tx, next.id, userId, b);
    if (!e.repeats || e.until || monthOfYmd(old.date) >= month) {
      await tx.expense.update({ where: { id }, data: this.data(b) });
      return;
    }
    const date = expenseDayIn({ date: b.date }, month);
    await tx.expense.update({ where: { id }, data: { until: dateCol(addDays(`${month}-01`, -1)) } });
    await tx.expense.create({ data: { ...this.data({ ...b, date }), clientKey: nextKey(id), createdById: userId } });
  }

  /** Ertadan boshlab takrorlanmaydi; shu kungacha hisoblangani qoladi. resume: adashib bosilganini qaytarish */
  async stop(id: string, resume: boolean) {
    // Eski bo'lagi davom ettirilsa, yangi summasi bilan birga har oy ikki marta ayirilardi
    if (resume && (await this.prisma.expense.count({ where: { clientKey: nextKey(id) } })))
      throw new ConflictException("Bu chiqim yangi summa bilan davom etyapti");
    const r = await this.prisma.expense.updateMany({ where: { id, repeats: true }, data: { until: resume ? null : dateCol(tashkentToday()) } });
    if (!r.count) throw new NotFoundException("Chiqim topilmadi");
    return { ok: true };
  }

  /** Korzinkaga: summa va izohi bilan qoladi, adashib oʻchirilsa tiklanadi */
  async drop(id: string, actorId: string) {
    const e = await this.prisma.expense.findUnique({ where: { id } });
    if (!e) throw new NotFoundException("Chiqim topilmadi");
    const sum = e.currency === "USD" ? `$${e.amount}` : `${formatSum(e.amount)} soʻm`;
    const title = [EXPENSE_LABELS[e.category], sum, e.date.toISOString().slice(0, 10), e.note?.slice(0, 40)].filter(Boolean).join(" · ");
    await this.trash.remove({ kind: "EXPENSE", id, title, actorId });
    return { ok: true };
  }
}
