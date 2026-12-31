import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query, Res } from "@nestjs/common";
import {
  billingSettingsInput,
  currentMonth,
  grantSubscriptionInput,
  groupFeeInput,
  offlinePaymentInput,
  offlineRestInput,
  offlineRestKindInput,
  paymentRejectInput,
  paymentRevokeInput,
  planInput,
  remindInput,
  studentFeeInput,
  type PaymentStatusName,
  subscriptionCancelInput,
} from "@onatili/shared";
import type { FastifyReply } from "fastify";
import { CurrentUser, Roles, type JwtUser, Perm } from "../auth/decorators";
import { parse } from "../admin/zod";
import { BillingService } from "./billing.service";
import { StudentFinishService } from "./finish.service";
import { OfflineMarkService } from "./offline-mark.service";
import { OfflineBillingService } from "./offline.service";
import { OfflineReminderService } from "./offline-reminder.service";
import { OfflineRestService } from "./offline-rest.service";
import { PaymentCancelService } from "./payment-cancel.service";

/** O'quvchi: tariflar, karta, chek yuborish */
@Controller("billing")
export class BillingController {
  constructor(private readonly svc: BillingService) {}

  @Get() view(@CurrentUser() u: JwtUser) {
    return this.svc.view(u.sub);
  }

  /** Tana: xom rasm baytlari (image/jpeg | image/png | image/webp) */
  @Roles("STUDENT")
  @Post("payments")
  submit(
    @CurrentUser() u: JwtUser,
    @Query("planId") planId: string | undefined,
    @Query("essayId") essayId: string | undefined,
    @Query("group") group: string | undefined,
    @Query("note") note: string | undefined,
    @Body() body: unknown,
  ) {
    return this.svc.submit(u.sub, group ? { group: true } : essayId ? { essayId } : { planId }, note ?? null, body);
  }

  @Delete("payments/:id") cancel(@CurrentUser() u: JwtUser, @Param("id") id: string) {
    return this.svc.cancel(u.sub, id);
  }
}

/** Ustoz (ega): to'lovlar, obunalar, tariflar, karta. Yordamchilar kira olmaydi. */
@Perm("PAYMENTS")
@Controller("admin")
export class AdminBillingController {
  constructor(
    private readonly svc: BillingService,
    private readonly undoer: PaymentCancelService,
  ) {}

  @Get("payments") list(@Query("status") status?: string) {
    const s: PaymentStatusName = status === "APPROVED" || status === "REJECTED" ? status : "PENDING";
    return this.svc.list(s);
  }

  @Get("payments/:id/receipt") async receipt(@Param("id") id: string, @Res() res: FastifyReply) {
    const r = await this.svc.receipt(id);
    return res.header("Content-Type", r.mime).header("Cache-Control", "private, no-store").send(r.data);
  }

  @Post("payments/:id/approve") @HttpCode(200) approve(@CurrentUser() u: JwtUser, @Param("id") id: string) {
    return this.svc.approve(u.sub, id);
  }

  @Post("payments/:id/reject") @HttpCode(200) reject(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: unknown) {
    return this.svc.reject(u.sub, id, parse(paymentRejectInput, b).reason);
  }

  /** Tasdiqlangan to'lovni bekor qilish (xato tasdiqlangan, pul qaytarilgan): obuna yopiladi, esse navbatdan chiqadi */
  @Post("payments/:id/revoke") @HttpCode(200) revoke(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: unknown) {
    return this.undoer.revoke(u.sub, id, parse(paymentRevokeInput, b).reason);
  }

  /** «Yozildi · Qaytarish»: endigina bosilgani xuddi bosilmagandek bo'ladi (chek yana kutadi, qo'lda yozilgani bekor) */
  @Post("payments/:id/undo") @HttpCode(200) undo(@CurrentUser() u: JwtUser, @Param("id") id: string) {
    return this.undoer.undo(u.sub, id);
  }

  @Get("subscriptions") subscriptions() {
    return this.svc.subscriptions();
  }

  @Post("subscriptions") grant(@CurrentUser() u: JwtUser, @Body() b: unknown) {
    const d = parse(grantSubscriptionInput, b);
    return this.svc.grant(u.sub, d.userId, d.planId, d.note);
  }

  @Post("subscriptions/:id/cancel") @HttpCode(200) cancelSub(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: unknown) {
    return this.undoer.cancelSubscription(u.sub, id, parse(subscriptionCancelInput, b ?? {}).money);
  }

  @Perm("PAYMENTS", "BILLING")
  @Get("plans")
  plans() {
    return this.svc.adminPlans();
  }

  @Perm("BILLING")
  @Post("plans")
  createPlan(@CurrentUser() u: JwtUser, @Body() b: unknown) {
    return this.svc.createPlan(u.sub, parse(planInput, b));
  }

  @Perm("BILLING")
  @Patch("plans/:id")
  updatePlan(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: unknown) {
    return this.svc.updatePlan(u.sub, id, parse(planInput.partial(), b));
  }

  @Perm("BILLING")
  @Get("billing-settings")
  async card() {
    return { card: await this.svc.card() };
  }

  @Perm("BILLING")
  @Put("billing-settings")
  saveCard(@CurrentUser() u: JwtUser, @Body() b: unknown) {
    return this.svc.saveCard(u.sub, parse(billingSettingsInput, b));
  }
}

/** Ustoz (ega): offline guruhlarning oylik to'lovlari */
@Perm("PAYMENTS")
@Controller("admin/offline-payments")
export class AdminOfflineBillingController {
  constructor(
    private readonly svc: OfflineBillingService,
    private readonly marks: OfflineMarkService,
    private readonly rest: OfflineRestService,
    private readonly reminder: OfflineReminderService,
    private readonly finisher: StudentFinishService,
  ) {}

  @Get() ledger(@Query("groupId") groupId = "", @Query("month") month?: string) {
    return this.svc.ledger(groupId, month || currentMonth());
  }

  /** Shu oy tushumi: hamma joydagi bilan bir xil hisob. groupId berilsa faqat shu guruhniki */
  @Get("income") income(@Query("month") month?: string, @Query("groupId") groupId?: string) {
    return this.svc.income(month || currentMonth(), groupId || undefined);
  }

  /** To'lov oynasi: o'quvchining oxirgi davri va keyingi davr boshlanishi */
  @Get("student/:studentId") nextPeriod(@Param("studentId") studentId: string) {
    return this.svc.nextPeriod(studentId);
  }

  @Put() mark(@CurrentUser() u: JwtUser, @Body() b: unknown) {
    return this.marks.mark(u.sub, parse(offlinePaymentInput, b));
  }

  /** Oyning qolgan puli (yoki uning bir qismi) */
  @Post("rest") @HttpCode(200) payRest(@CurrentUser() u: JwtUser, @Body() b: unknown) {
    return this.rest.pay(u.sub, parse(offlineRestInput, b));
  }

  /** Qisman to'langan oy: qolgani kutiladi (WAIT) yoki chegirma edi (DISCOUNT) */
  @Post("rest-kind") @HttpCode(200) restKind(@CurrentUser() u: JwtUser, @Body() b: unknown) {
    const d = parse(offlineRestKindInput, b);
    return this.rest.setKind(u.sub, d.studentId, d.month, d.kind);
  }

  /** whole=1: endigina bosilgan «Toʻladi»ni qaytarish (2–3 oylik boʻlsa hamma oyi); aks holda faqat shu oy */
  @Delete(":studentId/:month") unmark(
    @CurrentUser() u: JwtUser,
    @Param("studentId") studentId: string,
    @Param("month") month: string,
    @Query("whole") whole?: string,
    @Query("own") own?: string,
  ) {
    return this.marks.unmark(u.sub, studentId, month, { whole: whole === "1", own: own === "1" });
  }

  @Patch("groups/:id/fee") fee(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: unknown) {
    return this.svc.setFee(u.sub, id, parse(groupFeeInput, b).monthlyFeeUzs);
  }

  /** O'quvchining o'z narxi: bepul (0), chegirma yoki guruhniki (null) */
  @Patch("students/:id/fee") studentFee(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: unknown) {
    return this.svc.setStudentFee(u.sub, id, parse(studentFeeInput, b).feeUzs);
  }

  /** O'qishni tugatganlar: guruhdan chiqqan, qaytarish mumkin */
  @Get("finished") finished() {
    return this.finisher.list();
  }

  @Post("students/:id/finish") @HttpCode(200) finish(@CurrentUser() u: JwtUser, @Param("id") id: string) {
    return this.finisher.finish(u.sub, id);
  }

  @Post("students/:id/restore") @HttpCode(200) restore(@CurrentUser() u: JwtUser, @Param("id") id: string) {
    return this.finisher.restore(u.sub, id);
  }

  @Post("remind") @HttpCode(200) remind(@CurrentUser() u: JwtUser, @Body() b: unknown) {
    const d = parse(remindInput, b);
    return this.reminder.remind(u.sub, d.groupId, d.studentIds);
  }
}
