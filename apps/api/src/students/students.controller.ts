import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query, UseGuards } from "@nestjs/common";
import {
  contactsBulkInput,
  contactsPreviewInput,
  studentAccessInput,
  studentBlockInput,
  studentBulkInput,
  studentNewInput,
  studentReviewBulkInput,
  studentInfoInput,
  studentNameInput,
  studentUpdateInput,
} from "@onatili/shared";
import { z } from "zod";
import { parse } from "../admin/zod";
import { CurrentUser, Public, type JwtUser, Perm, can } from "../auth/decorators";
import { esc } from "../notify/telegram";
import { InternalGuard } from "../staff/internal.guard";
import { StaffService } from "../staff/staff.service";
import { UsersService } from "../users/users.service";
import { StudentContactsService } from "./student-contacts.service";
import { StudentInfoService } from "./student-info.service";
import { StudentReviewBulkService } from "./student-review-bulk.service";
import { StudentViewsService } from "./student-views.service";
import { StudentsService } from "./students.service";

/** Ustoz va yordamchi: o'quvchilar ro'yxati va kartasi. To'lov ma'lumotlari faqat egaga */
@Perm("STUDENTS")
@Controller("admin")
export class StudentsController {
  constructor(
    private readonly svc: StudentsService,
    private readonly info: StudentInfoService,
    private readonly bulkReview: StudentReviewBulkService,
    private readonly views: StudentViewsService,
  ) {}

  @Perm("STUDENTS", "EXTERNAL")
  @Get("roster")
  roster(@CurrentUser() u: JwtUser, @Query("groupId") groupId?: string, @Query("q") q?: string) {
    return this.svc.roster({ groupId, q }, can(u, "PAYMENTS"));
  }

  /** O'quvchi va ota-onalar, umumiy holati bilan (ro'yxatdagi ota-onalar, e'lon yuborishdagi qidiruv) */
  @Get("users") users(@CurrentUser() u: JwtUser, @Query("q") q?: string, @Query("role") role?: string) {
    return this.svc.allUsers(q, can(u, "PAYMENTS"), role === "PARENT" || role === "STUDENT" ? role : undefined);
  }

  /** «Kimlar ko'rinsin?»: har bir tanlovdagi son */
  @Get("students/views") viewCounts() {
    return this.views.counts();
  }

  /** Bitta o'quvchi ikki marta (botdagi + qo'lda kiritilgan). Birlashtirish faqat egada */
  @Perm("STUDENT_ACCESS")
  @Get("students/duplicates")
  duplicates() {
    return this.svc.duplicates();
  }

  /** Botdan o'zi kirgan, hali ko'rib chiqilmagan o'quvchilar */
  @Get("students/new") newcomers(@CurrentUser() u: JwtUser, @Query("view") view?: string) {
    return this.svc.newcomers(view === "old" || view === "archive" ? view : "active", can(u, "PAYMENTS"));
  }

  /** Navbatdagi ko'p o'quvchi bilan bir amal: guruhga, guruhsiz, arxivga, qaytarish, rad etish */
  @Post("students/review-bulk") @HttpCode(200) reviewBulk(@CurrentUser() u: JwtUser, @Body() b: unknown) {
    return this.bulkReview.run(u.sub, parse(studentReviewBulkInput, b), can(u, "STUDENT_ACCESS"));
  }

  /** "Mening o'quvchim": guruhga qo'shish (yoki guruhsiz qoldirish) */
  @Post("students/:id/accept") @HttpCode(200) accept(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: unknown) {
    const d = parse(z.object({ groupId: z.string().min(1).nullable().optional() }), b ?? {});
    return this.svc.accept(u.sub, id, d.groupId ?? null);
  }

  /** Qaytarib bo'lmaydi: faqat ega */
  @Perm("STUDENT_ACCESS")
  @Post("students/:id/link")
  @HttpCode(200)
  link(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: unknown) {
    return this.svc.linkToPlaceholder(u.sub, id, parse(z.object({ placeholderStudentId: z.string().min(1) }), b).placeholderStudentId);
  }

  /** Bitta o'quvchining ikkinchi Telegram hisobi shu hisobga qo'shiladi. Qaytarib bo'lmaydi: faqat ega */
  @Perm("STUDENT_ACCESS")
  @Post("students/:id/merge")
  @HttpCode(200)
  merge(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: unknown) {
    return this.svc.mergeTelegramDuplicate(u.sub, id, parse(z.object({ dropStudentId: z.string().min(1) }), b).dropStudentId);
  }

  @Post("students") create(@CurrentUser() u: JwtUser, @Body() b: unknown) {
    return this.svc.create(u.sub, parse(studentNewInput, b));
  }

  @Post("students/bulk") @HttpCode(200) bulk(@CurrentUser() u: JwtUser, @Body() b: unknown) {
    const d = parse(studentBulkInput, b);
    return this.svc.bulkCreate(u.sub, d.groupId, d.text);
  }

  @Get("students/:id") detail(@CurrentUser() u: JwtUser, @Param("id") id: string) {
    return this.svc.detail(id, can(u, "PAYMENTS"));
  }

  @Patch("students/:id") async update(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: unknown) {
    await this.svc.update(u.sub, id, parse(studentUpdateInput, b));
    return this.svc.detail(id, can(u, "PAYMENTS"));
  }

  /** Qo'shimcha ma'lumot va ota-ona raqamlari (qo'lda) */
  @Put("students/:id/info") async saveInfo(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: unknown) {
    await this.info.save(u.sub, id, parse(studentInfoInput, b));
    return this.svc.detail(id, can(u, "PAYMENTS"));
  }

  @Delete("students/:id") remove(@CurrentUser() u: JwtUser, @Param("id") id: string, @Query("force") force?: string) {
    return this.svc.remove(u.sub, id, { force: force === "1", isTeacher: can(u, "STUDENT_ACCESS") });
  }

  /** Kirish rejimi va bloklash: faqat ega */
  @Perm("STUDENT_ACCESS")
  @Patch("students/:id/access")
  async access(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: unknown) {
    await this.svc.setAccess(u.sub, id, parse(studentAccessInput, b).mode);
    return this.svc.detail(id, can(u, "PAYMENTS"));
  }

  @Perm("STUDENT_ACCESS")
  @Post("students/:id/block")
  @HttpCode(200)
  async block(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: unknown) {
    const d = parse(studentBlockInput, b);
    await this.svc.setBlocked(u.sub, id, d.blocked, d.reason);
    return this.svc.detail(id, can(u, "PAYMENTS"));
  }

  @Post("students/:id/invite") @HttpCode(200) invite(@Param("id") id: string) {
    return this.svc.resetInvite(id);
  }
}

/** Ota-ona raqamlari ro'yxat bilan (matn, Excel yoki CSV) */
@Perm("STUDENTS")
@Controller("admin/student-contacts")
export class StudentContactsController {
  constructor(private readonly svc: StudentContactsService) {}

  @Post("preview") @HttpCode(200) preview(@Body() b: unknown) {
    return this.svc.preview(parse(contactsPreviewInput, b));
  }

  @Post() @HttpCode(200) add(@CurrentUser() u: JwtUser, @Body() b: unknown) {
    return this.svc.add(u.sub, parse(contactsBulkInput, b));
  }
}

/** O'quvchi haqiqiy ismini yozadi: ustozga shundan keyin xabar boradi, chunki endi uni tanib bo'ladi */
@Controller("me")
export class StudentNameController {
  constructor(
    private readonly users: UsersService,
    private readonly svc: StudentsService,
    private readonly staff: StaffService,
  ) {}

  @Post("name") @HttpCode(200) async setName(@CurrentUser() u: JwtUser, @Body() b: unknown) {
    const me = await this.users.setOwnName(u.sub, parse(studentNameInput, b));
    await this.svc.alertNamed(u.sub);
    return me;
  }

  /** Keyin o'zgartirish: ustoz kim kimga aylanganini bilishi uchun xabar boradi */
  @Put("name") async rename(@CurrentUser() u: JwtUser, @Body() b: unknown) {
    const name = parse(studentNameInput, b);
    const { me, first, before } = await this.users.renameOwn(u.sub, name);
    if (first) await this.svc.alertNamed(u.sub);
    else if (before !== null && !(await this.svc.isUserAwaitingReview(u.sub)))
      await this.staff.alertOwners(`✏️ Oʻquvchi ismini oʻzgartirdi: <b>${esc(before)}</b> → <b>${esc(`${name.firstName} ${name.lastName}`)}</b>`);
    return me;
  }
}

export const botFrom = z.object({
  id: z.number().int().positive(),
  username: z.string().nullish(),
  first_name: z.string().min(1),
  last_name: z.string().nullish(),
});

/** Bot (ichki): o'quvchi shaxsiy havolani bosdi yoki ism-familiyasini botda yozdi */
@Controller("internal")
export class StudentsInternalController {
  constructor(
    private readonly svc: StudentsService,
    private readonly users: UsersService,
  ) {}

  /** Mini App'dagi kabi: ism bir marta yoziladi, keyin ustozga xabar boradi */
  @Public()
  @UseGuards(InternalGuard)
  @Post("student-name")
  @HttpCode(200)
  async name(@Body() b: unknown): Promise<{ status: "saved" | "locked" | "not_student" | "invalid"; name?: string; message?: string }> {
    const d = parse(z.object({ from: botFrom, firstName: z.string().max(200), lastName: z.string().max(200) }), b);
    const user = await this.users.byTelegramId(d.from.id);
    if (!user || user.role !== "STUDENT" || user.isBlocked) return { status: "not_student" };
    if (user.nameLocked) return { status: "locked", name: [user.firstName, user.lastName].filter(Boolean).join(" ") };
    const name = studentNameInput.safeParse({ firstName: d.firstName, lastName: d.lastName });
    if (!name.success) return { status: "invalid", message: name.error.issues[0]?.message };
    const me = await this.users.setOwnName(user.id, name.data);
    await this.svc.alertNamed(user.id);
    return { status: "saved", name: `${me.firstName} ${me.lastName ?? ""}`.trim() };
  }

  @Public()
  @UseGuards(InternalGuard)
  @Post("claim-student")
  @HttpCode(200)
  claim(@Body() b: unknown) {
    const d = parse(
      z.object({
        code: z.string().regex(/^[A-Za-z0-9_-]{6,16}$/),
        from: botFrom,
      }),
      b,
    );
    return this.svc.claimByInvite(d.code, d.from);
  }
}
