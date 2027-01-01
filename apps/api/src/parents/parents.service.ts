import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma } from "@onatili/db";
import { NAME_MATCH_THRESHOLD, nameMatchScore, type AdminParentLink, type ChildView } from "@onatili/shared";
import { ENV, type Env } from "../config/env";
import { esc } from "../notify/telegram";
import { childPlaceOf, childPlaceSelect } from "./child-place";
import { parentCardFor } from "./parent-card";
import { StaffNoticeService } from "../notify/staff-notice.service";
import { NotifyService, type Keyboard } from "../notify/notify.service";
import { PrismaService } from "../prisma/prisma.service";
import { byParentCode } from "./parent-code";
import { GroupInviteService } from "../students/group-invite.service";
import { StudentsService } from "../students/students.service";
import { TrashService } from "../trash/trash.service";
import { StaffService, type TelegramProfile } from "../staff/staff.service";
import { PARENT_INVITE_TTL_MS } from "../users/users.service";

/** Bitta o'quvchiga ulanishi mumkin bo'lgan faol (kutilayotgan yoki tasdiqlangan) ota-onalar soni */
export const MAX_PARENTS = 2;
const MANY_CHILDREN = 3;

export const normPhone = (p: string) => {
  const d = p.replace(/\D/g, "");
  return d ? `+${d}` : "";
};
const fullName = (u: { firstName: string; lastName: string | null }) => [u.firstName, u.lastName].filter(Boolean).join(" ");

export type ParentLinkResult =
  | { status: "created" | "exists"; studentName: string; linkStatus?: string }
  | { status: "invalid_code" | "not_own_contact" | "self" | "limit" | "rejected_before" | "is_student" };

const linkInclude = {
  parent: { select: { id: true, firstName: true, lastName: true, username: true, telegramId: true } },
  reviewedBy: { select: { firstName: true, lastName: true } },
  student: {
    select: {
      group: { select: { name: true } },
      user: { select: { id: true, firstName: true, lastName: true, username: true, phone: true, telegramId: true } },
    },
  },
} satisfies Prisma.ParentLinkInclude;

@Injectable()
export class ParentsService {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
    private readonly staff: StaffService,
    private readonly notify: NotifyService,
    private readonly students: StudentsService,
    private readonly trash: TrashService,
    private readonly notices: StaffNoticeService,
    private readonly groupInvites: GroupInviteService,
  ) {}

  // ---------------- Bot (ichki) ----------------

  /** O'quvchi (yoki istalgan foydalanuvchi) bot orqali o'z raqamini ulashdi */
  async saveOwnPhone(from: TelegramProfile, contact: { phone_number: string; user_id?: number }) {
    // Faqat o'z kontakti: boshqaning kontaktini forward qilib bo'lmaydi
    if (!contact.user_id || BigInt(contact.user_id) !== BigInt(from.id)) return { status: "not_own_contact" as const };
    const user = await this.staff.upsertTelegramUser(from);
    const phone = normPhone(contact.phone_number);
    const invited = await this.groupInvites.invitedTo(user.id);
    // Ustoz shu raqam bilan qo'lda kiritgan o'quvchi bo'lsa: guruh, davomat, to'lovlar shu hisobga o'tadi.
    // Ota-ona (ulanish so'rovi bor) bo'lsa birlashtirilmaydi: ustoz farzandni ota-onasi raqami bilan kiritgan bo'lishi mumkin
    const isParent = (await this.prisma.parentLink.count({ where: { parentId: user.id } })) > 0;
    const merged = isParent ? false : await this.students.claimByPhone(user.id, phone).catch(() => false);
    await this.prisma.user.update({ where: { id: user.id }, data: { phone } });
    const join = invited && (await this.groupInvites.settle(user.id, invited));
    return { status: merged ? ("merged" as const) : ("saved" as const), ...(join ? { join } : {}) };
  }

  /**
   * Ota-ona havolani ochdi: kod tekshiriladi va raqam kelguncha saqlanadi.
   * Havola orqali birinchi marta kelgan odam darhol ota-ona bo'ladi: o'quvchi sifatida ko'rinmaydi.
   */
  async setPending(from: TelegramProfile, code: string): Promise<{ status: "ok" | "invalid" | "self" }> {
    const student = await this.prisma.studentProfile.findFirst({
      where: byParentCode(code),
      select: { user: { select: { telegramId: true } } },
    });
    if (!student) return { status: "invalid" };
    const id = BigInt(from.id);
    if (student.user.telegramId === id) return { status: "self" };
    const { user, created } = await this.staff.upsertTelegramUserEx(from);
    if (created && user.role === "STUDENT") await this.prisma.user.update({ where: { id: user.id }, data: { role: "PARENT" } });
    await this.prisma.pendingParent.upsert({ where: { telegramId: id }, update: { code, createdAt: new Date() }, create: { telegramId: id, code } });
    return { status: "ok" };
  }

  /** Kod 24 soat amal qiladi; ulanish tugagach o'chiriladi (linkParent). Muddati o'tgan bo'lsa expired: raqam oddiy saqlanmaydi, ota-onaga aytiladi */
  async hasPending(telegramId: number): Promise<boolean> {
    const p = await this.prisma.pendingParent.findUnique({ where: { telegramId: BigInt(telegramId) }, select: { createdAt: true } });
    return !!p && Date.now() - p.createdAt.getTime() < PARENT_INVITE_TTL_MS;
  }

  async takePending(telegramId: number) {
    const id = BigInt(telegramId);
    const p = await this.prisma.pendingParent.findUnique({ where: { telegramId: id } });
    if (!p) return { code: null };
    // Kod shu yerda o'chirilmaydi: keyingi qadam xato bersa, ota-ona raqamini qayta ulashganda so'rovi yo'qolmasin
    if (Date.now() - p.createdAt.getTime() < PARENT_INVITE_TTL_MS) return { code: p.code };
    await this.prisma.pendingParent.deleteMany({ where: { telegramId: id } });
    return { code: null, expired: true };
  }

  /**
   * Ota-ona havola orqali botga kirib, o'z raqamini ulashdi.
   * Firibgarlikka qarshi: o'z akkaunti bo'lmasa rad etiladi; shubhali holatlar belgilanadi va ustoz ko'radi.
   */
  async linkParent(...args: Parameters<ParentsService["link"]>): Promise<ParentLinkResult> {
    const result = await this.link(...args);
    await this.prisma.pendingParent.deleteMany({ where: { telegramId: BigInt(args[1].id) } });
    return result;
  }

  private async link(
    code: string,
    from: TelegramProfile,
    contact: { phone_number: string; user_id?: number },
    relation?: string | null,
  ): Promise<ParentLinkResult> {
    const student = await this.prisma.studentProfile.findFirst({
      where: byParentCode(code),
      include: { user: true, parents: { where: { status: { in: ["PENDING", "APPROVED"] } } } },
    });
    if (!student) return { status: "invalid_code" };
    if (!contact.user_id || BigInt(contact.user_id) !== BigInt(from.id)) return { status: "not_own_contact" };
    if (student.user.telegramId === BigInt(from.id)) return { status: "self" };

    const parent = await this.staff.upsertTelegramUser(from);
    // Ustoz tasdiqlagan yoki guruhdagi o'quvchi boshqa o'quvchining ota-onasi bo'la olmaydi: aks holda hisobi ota-onaga aylanib, guruhdan chiqib qoladi
    if (parent.role === "STUDENT") {
      const own = await this.prisma.studentProfile.findUnique({ where: { userId: parent.id }, select: { acceptedAt: true, groupId: true } });
      if (own && (own.acceptedAt || own.groupId)) return { status: "is_student" };
    }
    const phone = normPhone(contact.phone_number);
    const existing = await this.prisma.parentLink.findUnique({ where: { parentId_studentId: { parentId: parent.id, studentId: student.id } } });
    if (existing?.status === "REJECTED") return { status: "rejected_before" };
    if (existing) return { status: "exists", studentName: fullName(student.user), linkStatus: existing.status };
    if (student.parents.length >= MAX_PARENTS) return { status: "limit" };

    // Shubhali belgilar (ustoz tekshirishi uchun)
    const [activity, children] = await Promise.all([
      this.activityOf(parent.id),
      this.prisma.parentLink.count({ where: { parentId: parent.id, status: { in: ["PENDING", "APPROVED"] } } }),
    ]);
    const flags: string[] = [];
    if (!student.user.phone) flags.push("no_student_phone");
    else if (normPhone(student.user.phone) === phone) flags.push("same_phone");
    if (activity > 0) flags.push("student_activity");
    if (children + 1 > MANY_CHILDREN) flags.push("many_children");

    const [link, parentNow] = await this.prisma.$transaction([
      this.prisma.parentLink.create({
        data: { parentId: parent.id, studentId: student.id, phone, relation: relation?.slice(0, 30) ?? null, flags },
      }),
      this.prisma.user.update({
        where: { id: parent.id },
        // Ilovada o'quvchi sifatida ishlamagan oddiy akkaunt ota-ona roliga o'tadi (xodimlarga tegilmaydi)
        // O'quvchi deb o'ylab farzandining ismini yozgan bo'lsa, ism Telegram'dagisiga qaytadi. O'z ismini yozgan bo'lsa, qoladi
        data: {
          phone,
          ...(parent.role === "STUDENT" && activity === 0
            ? {
                role: "PARENT",
                ...(parent.nameLocked && nameMatchScore(fullName(parent), fullName(student.user)) >= NAME_MATCH_THRESHOLD
                  ? { firstName: from.first_name, lastName: from.last_name ?? null, nameLocked: false }
                  : {}),
              }
            : {}),
        },
      }),
    ]);
    await this.notify.send(
      student.user.telegramId,
      `👨‍👩‍👦 <b>${esc(fullName(parentNow))}</b> sizning ota-onangiz sifatida ulanish soʻrovini yubordi. Ustoz tasdiqlagach, davomat xabarlari unga boradi.`,
    );
    const card = await this.parentCard(link.id);
    if (card) await this.staff.alertOwners(card.text, card.keyboard, card.rich, { kind: "pl", refId: link.id });
    return { status: "created", studentName: fullName(student.user) };
  }

  /** Hisob o'quvchi sifatida ishlatilganmi: bo'lsa roli ota-onaga o'zgarmaydi */
  private async activityOf(userId: string) {
    const where = { userId };
    const counts = await Promise.all([
      this.prisma.attempt.count({ where }),
      this.prisma.lessonProgress.count({ where }),
      this.prisma.essay.count({ where }),
      this.prisma.payment.count({ where }),
      this.prisma.subscription.count({ where }),
    ]);
    return counts.reduce((s, n) => s + n, 0);
  }

  // ---------------- O'quvchi ----------------

  async myParents(userId: string) {
    const sp = await this.prisma.studentProfile.findUnique({
      where: { userId },
      include: { parents: { include: { parent: { select: { firstName: true, lastName: true } } }, orderBy: { createdAt: "asc" } } },
    });
    if (!sp) throw new NotFoundException();
    const start = `p_${sp.parentLinkCode}`;
    const botUrl = `https://t.me/${this.env.BOT_USERNAME}?start=${start}`;
    const text = "Assalomu alaykum! Ona tili darslarimdagi davomatim haqida xabar olib turishingiz uchun shu havolani bosing:";
    return {
      inviteUrl: botUrl,
      shareUrl: `https://t.me/share/url?url=${encodeURIComponent(botUrl)}&text=${encodeURIComponent(text)}`,
      maxParents: MAX_PARENTS,
      parents: sp.parents.map((l) => ({ id: l.id, name: fullName(l.parent), status: l.status, relation: l.relation, rejectReason: l.rejectReason })),
    };
  }

  // ---------------- Ota-ona ----------------

  /** Ota-onaning farzandlari (yengil ro'yxat). Batafsil: ChildViewService */
  async myChildren(userId: string): Promise<ChildView[]> {
    const links = await this.prisma.parentLink.findMany({
      where: { parentId: userId, status: { in: ["PENDING", "APPROVED"] } },
      orderBy: { createdAt: "asc" },
      select: { status: true, student: { select: { id: true, ...childPlaceSelect } } },
    });
    return links.map((l) => ({ id: l.student.id, name: fullName(l.student.user), status: l.status, ...childPlaceOf(l.student) }));
  }

  // ---------------- Admin ----------------

  async list(status?: "PENDING" | "APPROVED" | "REJECTED"): Promise<AdminParentLink[]> {
    const rows = await this.prisma.parentLink.findMany({
      where: status ? { status } : {},
      include: linkInclude,
      orderBy: [{ createdAt: status === "PENDING" ? "asc" : "desc" }],
      take: 300,
    });
    return rows.map((l) => this.toAdmin(l));
  }

  async isAwaitingReview(id: string) {
    return (await this.prisma.parentLink.count({ where: { id, status: "PENDING" } })) > 0;
  }

  /** Ustozga boradigan ota-ona so'rovi kartasi (darhol xabar va /navbat uchun bir xil) */
  async parentCard(id: string) {
    const card = await parentCardFor(this.prisma, id);
    return card && { ...card, keyboard: this.reviewKeyboard(id) };
  }

  /** Hal qilingan kartaning birinchi qatori */
  private head(l: { parent: { firstName: string; lastName: string | null }; student: { user: { firstName: string; lastName: string | null } } }) {
    return `👨‍👩‍👦 Ota-ona soʻrovi: <b>${esc(fullName(l.parent))}</b> → <b>${esc(fullName(l.student.user))}</b>`;
  }

  reviewKeyboard(id: string): Keyboard {
    return [
      [
        { text: "✅ Tasdiqlash", data: `pl:a:${id}`, style: "success" },
        { text: "❌ Rad etish", data: `c|pl:r:${id}`, style: "danger" },
      ],
    ];
  }

  async approve(actorId: string, id: string) {
    const l = await this.prisma.parentLink.findUnique({ where: { id }, include: linkInclude });
    if (!l) throw new NotFoundException("Soʻrov topilmadi");
    if (l.status === "APPROVED") throw new ConflictException("Allaqachon tasdiqlangan");
    // Rad etilganni qayta tasdiqlash: o'quvchining faol ota-onalari chegarasi tekshiriladi
    if (l.status === "REJECTED") {
      const active = await this.prisma.parentLink.count({ where: { studentId: l.studentId, status: { in: ["PENDING", "APPROVED"] }, id: { not: id } } });
      if (active >= MAX_PARENTS) throw new ConflictException(`Oʻquvchida allaqachon ${MAX_PARENTS} ta ota-ona ulangan`);
    }
    await this.prisma.parentLink.update({ where: { id }, data: { status: "APPROVED", reviewedById: actorId, reviewedAt: new Date(), rejectReason: null } });
    await this.prisma.auditLog.create({ data: { actorId, action: "parent.approve", entity: "ParentLink", entityId: id } });
    await this.notices.clear("pl", id, "✅ Tasdiqlandi", this.head(l));
    await this.notify.send(
      l.parent.telegramId,
      `✅ Siz <b>${esc(fullName(l.student.user))}</b>ning ota-onasi sifatida tasdiqlandingiz.\n\nEndi farzandingizning davomati haqidagi xabarlar shu yerga keladi.`,
    );
    await this.notify.send(l.student.user.telegramId, `✅ Ota-onangiz <b>${esc(fullName(l.parent))}</b> tasdiqlandi.`);
    return { ok: true };
  }

  async reject(actorId: string, id: string, reason: string) {
    const r = reason.trim();
    if (!r) throw new BadRequestException("Rad etish sababini yozing");
    const l = await this.prisma.parentLink.findUnique({ where: { id }, include: linkInclude });
    if (!l) throw new NotFoundException("Soʻrov topilmadi");
    if (l.status === "REJECTED") throw new ConflictException("Allaqachon rad etilgan");
    await this.prisma.parentLink.update({
      where: { id },
      data: { status: "REJECTED", reviewedById: actorId, reviewedAt: new Date(), rejectReason: r.slice(0, 300) },
    });
    await this.prisma.auditLog.create({ data: { actorId, action: "parent.reject", entity: "ParentLink", entityId: id, meta: { reason: r } } });
    await this.notices.clear("pl", id, "❌ Rad etildi", this.head(l));
    await this.notify.send(
      l.student.user.telegramId,
      `❌ Ota-ona ulanish soʻrovi rad etildi.\nSabab: ${esc(r)}\n\nIlovani ochib, haqiqiy ota-onangizni qayta ulang.`,
    );
    await this.notify.send(
      l.parent.telegramId,
      `❌ <b>${esc(fullName(l.student.user))}</b>ning ota-onasi sifatida ulanish soʻrovingiz rad etildi.\nSabab: ${esc(r)}\n\nSavollar boʻlsa, ustozga murojaat qiling.`,
    );
    return { ok: true };
  }

  /** Ulanishni o'chirish (xato yoki begona odam): Korzinkaga, istalgan payt tiklash mumkin. Ota-ona qayta so'rov yuborishi ham mumkin */
  async remove(actorId: string, id: string) {
    const l = await this.prisma.parentLink.findUnique({ where: { id }, include: linkInclude });
    if (!l) throw new NotFoundException("Ulanish topilmadi");
    await this.trash.remove({ kind: "PARENT_LINK", id, title: `${fullName(l.parent)} → ${fullName(l.student.user)}`, actorId });
    await this.prisma.auditLog.create({
      data: { actorId, action: "parent.delete", entity: "ParentLink", entityId: id, meta: { parent: fullName(l.parent), student: fullName(l.student.user) } },
    });
    return { ok: true };
  }

  private toAdmin(l: Prisma.ParentLinkGetPayload<{ include: typeof linkInclude }>): AdminParentLink {
    return {
      id: l.id,
      status: l.status,
      relation: l.relation,
      phone: l.phone,
      flags: l.flags,
      createdAt: l.createdAt.toISOString(),
      reviewedAt: l.reviewedAt?.toISOString() ?? null,
      reviewedBy: l.reviewedBy ? fullName(l.reviewedBy) : null,
      rejectReason: l.rejectReason,
      parent: { id: l.parent.id, name: fullName(l.parent), username: l.parent.username, telegramId: String(l.parent.telegramId) },
      student: {
        userId: l.student.user.id,
        name: fullName(l.student.user),
        username: l.student.user.username,
        phone: l.student.user.phone,
        // Ustoz qo'lda kiritgan, hali botga kirmagan o'quvchida null
        telegramId: l.student.user.telegramId === null ? null : String(l.student.user.telegramId),
        groupName: l.student.group?.name ?? null,
      },
    };
  }
}
