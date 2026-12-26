import { Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@onatili/db";
import { addDays, currentMonth, expenseDayIn, type ExpenseInput, monthOfYmd, tashkentToday } from "@onatili/shared";
import { PrismaService } from "../prisma/prisma.service";
import { planOf } from "./expense-rows";

const dateCol = (ymd: string) => new Date(`${ymd}T00:00:00Z`);

/** Chiqim yozish, o'zgartirish, to'xtatish. O'qish — expense-rows.ts */
@Injectable()
export class ExpenseService {
  constructor(private readonly prisma: PrismaService) {}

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
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Expense" WHERE id = ${id} FOR UPDATE`;
      const e = await tx.expense.findUnique({ where: { id } });
      if (!e) throw new NotFoundException("Chiqim topilmadi");
      const month = currentMonth();
      const old = planOf(e);
      if (!e.repeats || e.until || monthOfYmd(old.date) >= month) {
        await tx.expense.update({ where: { id }, data: this.data(b) });
        return;
      }
      const date = expenseDayIn({ date: b.date }, month);
      await tx.expense.update({ where: { id }, data: { until: dateCol(addDays(`${month}-01`, -1)) } });
      await tx.expense.create({ data: { ...this.data({ ...b, date }), createdById: userId } });
    });
    return { ok: true };
  }

  /** Ertadan boshlab takrorlanmaydi; shu kungacha hisoblangani qoladi. resume: adashib bosilganini qaytarish */
  async stop(id: string, resume: boolean) {
    const r = await this.prisma.expense.updateMany({ where: { id, repeats: true }, data: { until: resume ? null : dateCol(tashkentToday()) } });
    if (!r.count) throw new NotFoundException("Chiqim topilmadi");
    return { ok: true };
  }

  async drop(id: string) {
    const r = await this.prisma.expense.deleteMany({ where: { id } });
    if (!r.count) throw new NotFoundException("Chiqim topilmadi");
    return { ok: true };
  }
}
