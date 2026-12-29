import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Module, Param, Post, Put, Query } from "@nestjs/common";
import { expenseInput, financeSettingsInput, monthBounds } from "@onatili/shared";
import { z } from "zod";
import { parseRange } from "../admin/stats-range";
import { parse } from "../admin/zod";
import { CurrentUser, type JwtUser, Roles } from "../auth/decorators";
import { PrismaService } from "../prisma/prisma.service";
import { ExpenseService } from "./expense.service";
import { loadExpenses, upcomingExpenses } from "./expense-rows";
import { FinanceService } from "./finance.service";

const TZ = 5 * 3600_000;
const month = (m?: string) => {
  if (!m) return new Date(Date.now() + TZ).toISOString().slice(0, 7);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(m)) throw new BadRequestException("Oy notoʻgʻri");
  return m;
};

/** Hisob-kitob: pulga oid hamma narsa — faqat ega (ustoz) */
@Roles("TEACHER")
@Controller("admin/finance")
export class FinanceController {
  constructor(
    private readonly svc: FinanceService,
    private readonly exp: ExpenseService,
    private readonly prisma: PrismaService,
  ) {}

  @Get() summary(@Query("month") m?: string) {
    return this.svc.summary(month(m));
  }
  /** Davr (from/to, range=all) yoki butun oy (month) chiqimlari */
  @Get("expenses") async expenses(@Query() q: Record<string, string | undefined>) {
    if (q.from || q.range) return loadExpenses(this.prisma, await parseRange(this.prisma, q));
    const { start, end } = monthBounds(month(q.month));
    return loadExpenses(this.prisma, { from: start, to: end });
  }
  @Get("expenses/upcoming") upcoming() {
    return upcomingExpenses(this.prisma);
  }
  @Post("expenses") add(@CurrentUser() u: JwtUser, @Body() b: unknown) {
    return this.exp.add(u.sub, parse(expenseInput, b));
  }
  @Put("expenses/:id") update(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: unknown) {
    return this.exp.update(id, u.sub, parse(expenseInput, b));
  }
  @Post("expenses/:id/stop") @HttpCode(200) stop(@Param("id") id: string, @Body() b: unknown) {
    return this.exp.stop(id, parse(z.object({ resume: z.boolean().default(false) }), b ?? {}).resume);
  }
  @Delete("expenses/:id") drop(@CurrentUser() u: JwtUser, @Param("id") id: string) {
    return this.exp.drop(id, u.sub);
  }
  @Get("ai") ai() {
    return this.svc.ai();
  }
  @Put("settings") settings(@Body() b: unknown) {
    return this.svc.saveSettings(parse(financeSettingsInput, b));
  }
}

@Module({ controllers: [FinanceController], providers: [FinanceService, ExpenseService] })
export class FinanceModule {}
