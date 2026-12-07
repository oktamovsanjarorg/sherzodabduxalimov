import { Body, Controller, HttpCode, Module, Post, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { parse } from "../admin/zod";
import { Public } from "../auth/decorators";
import { InternalGuard } from "../staff/internal.guard";
import { PrismaService } from "../prisma/prisma.service";
import { ReviewService } from "./review.service";
import { StaffQueueService } from "./staff-queue.service";

/** Bot (ichki): ustoz xabardagi tugmani bosdi */
@Controller("internal")
export class ReviewController {
  constructor(
    private readonly review: ReviewService,
    private readonly staffQueue: StaffQueueService,
    private readonly prisma: PrismaService,
  ) {}

  @Public()
  @UseGuards(InternalGuard)
  @Post("review")
  @HttpCode(200)
  handle(@Body() b: unknown) {
    const d = parse(z.object({ telegramId: z.number().int().positive(), data: z.string().min(1).max(64) }), b);
    return this.review.handle(d.telegramId, d.data);
  }

  /** Bot: ustoz /navbat yozdi — kutayotganlar jadvali */
  @Public()
  @UseGuards(InternalGuard)
  @Post("queue")
  @HttpCode(200)
  async queue(@Body() b: unknown) {
    const d = parse(z.object({ telegramId: z.number().int().positive() }), b);
    if (!(await this.review.isTeacher(d.telegramId))) return { denied: true };
    return this.staffQueue.summary();
  }

  /** Bot ishga tushganda: /navbat buyrug'i faqat ustozlar menyusida ko'rinsin */
  @Public()
  @UseGuards(InternalGuard)
  @Post("staff-chats")
  @HttpCode(200)
  async staffChats() {
    const t = await this.prisma.user.findMany({ where: { role: "TEACHER", isBlocked: false, telegramId: { not: null } }, select: { telegramId: true } });
    return { chatIds: t.map((u) => Number(u.telegramId)) };
  }
}

@Module({ controllers: [ReviewController], providers: [ReviewService, StaffQueueService] })
export class ReviewModule {}
