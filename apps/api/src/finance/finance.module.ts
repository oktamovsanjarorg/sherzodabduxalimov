import { BadRequestException, Body, Controller, Delete, Get, Module, Param, Post, Put, Query } from "@nestjs/common";
import { expenseInput, financeSettingsInput } from "@onatili/shared";
import { parse } from "../admin/zod";
import { CurrentUser, type JwtUser, Roles } from "../auth/decorators";
import { FinanceService } from "./finance.service";

const TZ = 5 * 3600_000;
const month = (m?: string) => {
  if (!m) return new Date(Date.now() + TZ).toISOString().slice(0, 7);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(m)) throw new BadRequestException("Oy noto'g'ri");
  return m;
};

/** Hisob-kitob: pulga oid hamma narsa — faqat ega (ustoz) */
@Roles("TEACHER")
@Controller("admin/finance")
export class FinanceController {
  constructor(private readonly svc: FinanceService) {}

  @Get() summary(@Query("month") m?: string) {
    return this.svc.summary(month(m));
  }
  @Get("expenses") expenses(@Query("month") m?: string) {
    return this.svc.expenses(month(m));
  }
  @Post("expenses") add(@CurrentUser() u: JwtUser, @Body() b: unknown) {
    return this.svc.addExpense(u.sub, parse(expenseInput, b));
  }
  @Put("expenses/:id") update(@Param("id") id: string, @Body() b: unknown) {
    return this.svc.updateExpense(id, parse(expenseInput, b));
  }
  @Delete("expenses/:id") drop(@Param("id") id: string) {
    return this.svc.dropExpense(id);
  }
  @Get("ai") ai() {
    return this.svc.ai();
  }
  @Put("settings") settings(@Body() b: unknown) {
    return this.svc.saveSettings(parse(financeSettingsInput, b));
  }
}

@Module({ controllers: [FinanceController], providers: [FinanceService] })
export class FinanceModule {}
