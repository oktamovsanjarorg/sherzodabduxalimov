import { Controller, Get, HttpCode, Param, Post } from "@nestjs/common";
import type { PlatformAdvice, StudentAdvice, StudentSummaryReply, StudentSummaryView } from "@onatili/shared";
import { CurrentUser, type JwtUser, Perm, can } from "../auth/decorators";
import { PrismaService } from "../prisma/prisma.service";
import { platformAdvice } from "./platform-advice";
import { studentAdvice } from "./student-advice";
import { StudentSummaryService } from "./summary/student-summary.service";

/** Ustoz yordamchisi: bazadagi faktlardan tavsiyalar (har tavsiya aniq raqam va amal). AI faqat «AI xulosasi»da, ustoz bosganda */
@Perm("STATS")
@Controller("admin")
export class AdvisorController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly summary: StudentSummaryService,
  ) {}

  @Get("advisor") async platform(@CurrentUser() u: JwtUser): Promise<PlatformAdvice> {
    const d = await platformAdvice(this.prisma);
    // Yordamchi (ASSISTANT) pulga oid ma'lumot ko'rmaydi
    return can(u, "PAYMENTS") ? d : { ...d, advice: d.advice.filter((a) => a.area !== "payments") };
  }

  @Perm("STATS", "STUDENTS")
  @Get("students/:id/advisor")
  student(@Param("id") id: string): Promise<StudentAdvice> {
    return studentAdvice(this.prisma, id);
  }

  /** Saqlangan xulosa (AI chaqirilmaydi) */
  @Perm("STATS", "STUDENTS")
  @Get("students/:id/summary")
  summaryOf(@Param("id") id: string): Promise<StudentSummaryView> {
    return this.summary.view(id);
  }

  /** «Xulosa so'rash» va «Yangilash» */
  @Perm("STATS", "STUDENTS")
  @Post("students/:id/summary")
  @HttpCode(200)
  askSummary(@Param("id") id: string): Promise<StudentSummaryReply> {
    return this.summary.ask(id);
  }
}
