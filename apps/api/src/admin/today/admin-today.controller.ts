import { Controller, Get } from "@nestjs/common";
import { canRemind, tashkentToday, type AdminToday, type GradingQueue } from "@onatili/shared";
import { CurrentUser, Perm, Roles, type JwtUser, can } from "../../auth/decorators";
import { defaultMonthlyFee } from "../../billing/fee";
import { payStateOf, payStateSelect, studentFee } from "../../billing/offline-state";
import { openPromises } from "../../billing/promises";
import { PrismaService } from "../../prisma/prisma.service";
import { attendanceTodo } from "../attendance-todo";
import { gradingQueue, gradingWaiting } from "./grading-queue";
import { todayLessons } from "./today-lessons";

const DAY = 86_400_000;

/** Panel "Bugun" va "Baholash" navbati: faqat o'qiydi. Har son o'z ruxsati bilan: ruxsat yo'q bo'lsa null */
@Roles("TEACHER", "ASSISTANT")
@Controller("admin")
export class AdminTodayController {
  constructor(private readonly prisma: PrismaService) {}

  @Get("today")
  async today(@CurrentUser() u: JwtUser): Promise<AdminToday> {
    const pay = can(u, "PAYMENTS");
    const [overduePayments, receipts, newStudents, parentRequests, waitingMessages, grading, lessons, todo, mine] = await Promise.all([
      pay ? this.overduePayments() : null,
      pay ? this.prisma.payment.count({ where: { status: "PENDING" } }) : null,
      can(u, "STUDENTS")
        ? this.prisma.studentProfile.count({ where: { acceptedAt: null, user: { role: "STUDENT", isBlocked: false, telegramId: { not: null } } } })
        : null,
      can(u, "PARENTS") ? this.prisma.parentLink.count({ where: { status: "PENDING" } }) : null,
      can(u, "PARENTS") ? this.prisma.chatMessage.groupBy({ by: ["userId"], where: { direction: "IN", handledAt: null } }).then((r) => r.length) : null,
      can(u, "ESSAYS") ? gradingWaiting(this.prisma) : null,
      todayLessons(this.prisma),
      attendanceTodo(this.prisma),
      this.mine(u.sub),
    ]);
    return {
      date: tashkentToday(),
      todo: { overduePayments, receipts, newStudents, parentRequests, waitingMessages, grading },
      lessons,
      nextLessonGroupId: lessons.find((l) => l.state !== "DONE")?.groupId ?? null,
      missed: todo.attendanceMissed,
      mine,
    };
  }

  /** Bitta baholash navbati: sinov yozma ishi, guruh essesi, ustozga yuborilganlar */
  @Perm("ESSAYS")
  @Get("grading-queue")
  queue(): Promise<GradingQueue> {
    return gradingQueue(this.prisma);
  }

  /** Kechikkan to'lovlar: To'lovlar sahifasidagi «Qarzdor» bilan bir xil. Va'da bergan o'quvchi va'da kunigacha sanalmaydi */
  private async overduePayments() {
    const [students, defaultFee] = await Promise.all([
      this.prisma.studentProfile.findMany({
        where: { group: { isActive: true }, user: { role: "STUDENT", isBlocked: false } },
        select: { id: true, ...payStateSelect, group: { select: { monthlyFeeUzs: true } } },
      }),
      defaultMonthlyFee(this.prisma),
    ]);
    const promises = await openPromises(this.prisma, students, tashkentToday());
    const days = students
      .map((s) => ({ ...payStateOf(s, studentFee(s.feeUzs, s.group?.monthlyFeeUzs, defaultFee)), promise: promises.get(s.id) ?? null }))
      .flatMap((p) => (canRemind(p) ? [p.days] : []));
    return { count: days.length, maxDays: Math.max(0, ...days) };
  }

  /** Shu xodim baholagan esselar: erkin va guruh essesi (EssayReview) hamda sinov yozma ishi (ExternalEssay) */
  private async mine(userId: string) {
    const today = tashkentToday();
    const dayStart = new Date(`${today}T00:00:00+05:00`);
    // Hafta dushanbadan
    const weekStart = new Date(dayStart.getTime() - ((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7) * DAY);
    const graded = async (since: Date) => {
      const [a, b] = await Promise.all([
        this.prisma.essayReview.count({ where: { source: "TEACHER", reviewerId: userId, createdAt: { gte: since } } }),
        this.prisma.externalEssay.count({ where: { reviewedById: userId, reviewedAt: { gte: since } } }),
      ]);
      return a + b;
    };
    const [gradedToday, gradedWeek] = await Promise.all([graded(dayStart), graded(weekStart)]);
    return { gradedToday, gradedWeek };
  }
}
