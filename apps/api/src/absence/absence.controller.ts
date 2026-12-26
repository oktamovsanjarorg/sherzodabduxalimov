import { Body, Controller, Delete, HttpCode, Param, Post, UseGuards } from "@nestjs/common";
import { ABSENCE_KINDS, absenceNoticeInput } from "@onatili/shared";
import { z } from "zod";
import { parse } from "../admin/zod";
import { CurrentUser, type JwtUser, Public } from "../auth/decorators";
import { InternalGuard } from "../staff/internal.guard";
import { AbsenceService } from "./absence.service";

const answerBody = z.object({ telegramId: z.number().int().positive(), attendanceId: z.string().min(1).max(40), kind: z.enum(ABSENCE_KINDS) });

@Controller()
export class AbsenceController {
  constructor(private readonly absence: AbsenceService) {}

  /** Bot: «Nega kelmadi?» ostidagi tugma */
  @Public()
  @UseGuards(InternalGuard)
  @Post("internal/absence-answer")
  @HttpCode(200)
  answer(@Body() b: unknown) {
    const d = parse(answerBody, b);
    return this.absence.answer(d.telegramId, d.attendanceId, d.kind);
  }

  /** O'quvchi yoki tasdiqlangan ota-ona: shu kuni darsga kelmaydi */
  @Post("me/absence")
  @HttpCode(200)
  async tell(@CurrentUser() u: JwtUser, @Body() b: unknown) {
    return { absence: await this.absence.tell(u.sub, parse(absenceNoticeInput, b)) };
  }

  @Delete("me/absence/:id")
  async cancel(@CurrentUser() u: JwtUser, @Param("id") id: string) {
    return { absence: await this.absence.cancel(u.sub, id) };
  }
}
