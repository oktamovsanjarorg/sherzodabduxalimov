import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import type { GroupInvite } from "@onatili/shared";
import { randomBytes } from "node:crypto";
import { fullName } from "../common/full-name";
import { ENV, type Env } from "../config/env";
import { esc } from "../notify/telegram";
import { PrismaService } from "../prisma/prisma.service";
import { StaffService, type TelegramProfile } from "../staff/staff.service";
import { StudentsService } from "./students.service";

/** 128 bit: kodni taxmin qilib yoki terib topib bo'lmaydi. Telegram start qiymati 64 belgigacha, bu 22 ta */
const newCode = () => randomBytes(16).toString("base64url");

export interface JoinReply {
  /** ask_phone: raqam so'raladi, qolgani — hozir qo'shilmaydi */
  status: "ask_phone" | "already" | "other_group" | "parent" | "staff" | "blocked" | "invalid";
  groupName?: string;
}

/** Guruh havolasidan kelgan odam raqamini ulashgach */
export interface JoinOutcome {
  /** joined: ro'yxatdagi yozuviga ulandi; review: ustoz ko'rib chiqadi */
  status: "joined" | "review" | "blocked";
  groupName: string;
  name: string;
  needsName: boolean;
}

/**
 * Guruh havolasi (t.me/bot?start=g_<kod>): bitta havola butun guruhga. Havolaning o'zi hech kimni guruhga qo'shmaydi:
 * bot Telegram tasdiqlagan raqamni so'raydi, raqam ustoz kiritgan yozuvga mos kelsa (StudentsService.claimByPhone) o'quvchi
 * tasdiqsiz tushadi, mos kelmasa «Ko'rib chiqish»da shu guruh yozilgan holda kutadi.
 */
@Injectable()
export class GroupInviteService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly staff: StaffService,
    private readonly students: StudentsService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  private view(inviteCode: string | null): GroupInvite {
    return { inviteUrl: inviteCode ? `https://t.me/${this.env.BOT_USERNAME}?start=g_${inviteCode}` : null };
  }

  // ---------------- Panel ----------------

  async get(groupId: string): Promise<GroupInvite> {
    const g = await this.prisma.group.findUnique({ where: { id: groupId }, select: { inviteCode: true } });
    if (!g) throw new NotFoundException("Guruh topilmadi");
    return this.view(g.inviteCode);
  }

  /** Yangi havola. Avvalgisi (bo'lsa) shu zahoti ishlamay qoladi */
  reset(actorId: string, groupId: string) {
    return this.write(actorId, groupId, newCode());
  }

  disable(actorId: string, groupId: string) {
    return this.write(actorId, groupId, null);
  }

  private async write(actorId: string, groupId: string, inviteCode: string | null): Promise<GroupInvite> {
    const { count } = await this.prisma.group.updateMany({ where: { id: groupId }, data: { inviteCode } });
    if (!count) throw new NotFoundException("Guruh topilmadi");
    await this.prisma.auditLog.create({ data: { actorId, action: inviteCode ? "group.invite" : "group.invite.off", entity: "Group", entityId: groupId } });
    return this.view(inviteCode);
  }

  // ---------------- Bot ----------------

  /** Havola bosildi: guruh eslab qolinadi (bot qayta ishga tushsa ham), keyin raqam so'raladi */
  async join(code: string, from: TelegramProfile): Promise<JoinReply> {
    const group = await this.prisma.group.findUnique({ where: { inviteCode: code }, select: { id: true, name: true, isActive: true } });
    if (!group?.isActive) return { status: "invalid" };
    const telegramId = BigInt(from.id);
    const before = await this.prisma.user.findUnique({
      where: { telegramId },
      select: { role: true, isBlocked: true, _count: { select: { parentLinks: { where: { status: { in: ["PENDING", "APPROVED"] } } } } } },
    });
    if (before?.isBlocked) return { status: "blocked" };
    if (before?.role === "PARENT" || (before?.role === "STUDENT" && before._count.parentLinks > 0)) return { status: "parent" };
    const user = await this.staff.upsertTelegramUser(from, "bot");
    if (user.role !== "STUDENT") return { status: "staff" };

    const sp = await this.prisma.studentProfile.findUnique({ where: { userId: user.id }, select: { groupId: true, group: { select: { name: true } } } });
    if (sp?.group) return { status: sp.groupId === group.id ? "already" : "other_group", groupName: sp.group.name };
    await this.prisma.studentProfile.upsert({
      where: { userId: user.id },
      // Arxivda bo'lsa navbatga qaytadi: havolani hozir bosdi
      update: { invitedGroupId: group.id, archivedAt: null },
      create: { userId: user.id, invitedGroupId: group.id, parentLinkCode: randomBytes(4).toString("hex").toUpperCase() },
    });
    // Avval ota-ona havolasini ochgan bo'lsa: endi ulashadigan raqami ota-ona sifatida emas, o'quvchi sifatida qabul qilinadi
    await this.prisma.pendingParent.deleteMany({ where: { telegramId } });
    return { status: "ask_phone", groupName: group.name };
  }

  /** Qaysi guruh havolasidan kelgan (hali guruhsiz) */
  async invitedTo(userId: string): Promise<{ name: string } | null> {
    const sp = await this.prisma.studentProfile.findUnique({ where: { userId }, select: { groupId: true, invitedGroup: { select: { name: true } } } });
    return sp && !sp.groupId ? sp.invitedGroup : null;
  }

  /** Raqam kutilyaptimi: o'quvchi uni matn qilib yozsa, bot tugmani qayta ko'rsatadi */
  async awaitsPhone(telegramId: number): Promise<boolean> {
    const where = { groupId: null, acceptedAt: null, invitedGroupId: { not: null }, user: { telegramId: BigInt(telegramId), phone: null } };
    return (await this.prisma.studentProfile.count({ where })) > 0;
  }

  /**
   * Raqam olindi va claimByPhone ishlab bo'ldi: natija bazadagi holatdan o'qiladi, shuning uchun ikki marta ulashilsa ham bir xil.
   * invited: raqamni olishdan oldingi invitedTo() (birlashganda bo'shaydi)
   */
  async settle(userId: string, invited: { name: string }): Promise<JoinOutcome | null> {
    const sp = await this.prisma.studentProfile.findUnique({ where: { userId }, include: { user: true, group: { select: { name: true } } } });
    if (sp?.user.role !== "STUDENT") return null;
    const name = fullName(sp.user);
    const reply = { groupName: sp.group?.name ?? invited.name, name, needsName: !sp.user.nameLocked };
    if (sp.user.isBlocked) return { status: "blocked", ...reply };
    if (sp.group) return { status: "joined", ...reply };
    if (!sp.acceptedAt) await this.students.alertNamed(userId);
    else {
      // Ustoz avval guruhsiz qoldirgan (masalan, online) o'quvchi navbatda ko'rinmaydi: xabar bilan aytamiz, bir marta
      const { count } = await this.prisma.studentProfile.updateMany({ where: { id: sp.id, invitedGroupId: { not: null } }, data: { invitedGroupId: null } });
      if (count)
        await this.staff.alertOwners(
          `👥 <b>${esc(name)}</b> «${esc(invited.name)}» guruhining havolasini bosdi. Hozir guruhsiz, raqami roʻyxatdagi boshqa yozuvga mos kelmadi.\n` +
            "Guruhga qoʻshish: panelda <b>Oʻquvchilar</b> → ismini bosing → <b>Sozlamalar</b>.",
        );
    }
    return { status: "review", ...reply };
  }
}
