import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@onatili/db";
import {
  ATTENDANCE_STATUSES,
  NAME_MATCH_THRESHOLD,
  STAFF_ROLES,
  currentMonth,
  nameMatchScore,
  periodLabel,
  tashkentToday,
  normUzPhone,
  parseStudentLine,
  type AdminUserRow,
  type AttendanceStatusName,
  type RosterRow,
  type StudentNewInput,
  type StudentUpdateInput,
  phoneKey,
  type StudentDetail,
  type NewcomerRow,
  type NewcomersResult,
  type InboxView,
  type DuplicateRow,
} from "@onatili/shared";
import { reasonOf } from "../absence/reason";
import { randomBytes } from "node:crypto";
import { AccessService, isFullAccess } from "../access/access.service";
import { ENV, type Env } from "../config/env";
import { ExternalStudentService } from "../external/external-student.service";
import { PrismaService } from "../prisma/prisma.service";
import { fullName } from "../common/full-name";
import { userSearchWhere } from "../users/user-search";
import { TrashService } from "../trash/trash.service";
import { defaultMonthlyFee, effectiveFee } from "../billing/fee";
import { notFinished } from "../billing/finished";
import { paymentRest } from "../billing/offline-money";
import { effective, monthPayment, paidNowWhere } from "../billing/offline-period";
import { fillStartedOn, payStateOf, payStateSelect } from "../billing/offline-state";
import { NotifyService, type Keyboard } from "../notify/notify.service";
import { lastSeen, viewWhere } from "./inbox-archive";
import { mergeDuplicate } from "./merge-duplicate";
import { keepParentCode, moveRecords } from "./merge-listed";
import { mergeFinder } from "./merge-targets";
import { mergedPlace, reviewGroups } from "./group-place";
import { moveStudentWork } from "./merge-work";
import { belongsToOther } from "./same-person";
import { studentDebt } from "./student-debt";
import { appPaymentView, cancelledMonths } from "./student-payments";
import { contactRows, contactsInclude, infoView } from "./student-info.service";
import { paidSubscription, stateOf, stateSelect } from "./student-state";
import { viewFilter } from "./student-views.service";
import { esc } from "../notify/telegram";
import { staffCardHtml } from "../notify/rich";
import { StaffNoticeService } from "../notify/staff-notice.service";
import { StaffService, type TelegramProfile } from "../staff/staff.service";

const DAY = 86_400_000;
const code = () => randomBytes(6).toString("base64url");
const pct = (score: number | null, max: number | null) => (score !== null && max ? Math.round((score / max) * 100) : 0);

const rosterInclude = (since: Date) =>
  ({
    user: {
      select: {
        id: true,
        firstName: true,
        lastName: true,
        username: true,
        phone: true,
        telegramId: true,
        lastBotAt: true,
        lastAppAt: true,
        botJoinedAt: true,
        isBlocked: true,
        blockedReason: true,
        // Oxirgi obuna, tugagani ham: «Obunasi tugagan» o'quvchi online bo'lib qoladi
        subscriptions: { where: paidSubscription, orderBy: { endsAt: "desc" }, take: 1, select: { endsAt: true } },
      },
    },
    group: { select: { id: true, name: true, isActive: true, monthlyFeeUzs: true } },
    parents: { where: { status: { in: ["PENDING", "APPROVED"] } }, select: { status: true } },
    _count: { select: { contacts: true } },
    offlinePayments: payStateSelect.offlinePayments,
    attendance: { where: { date: { gte: since } }, select: { status: true } },
  }) satisfies Prisma.StudentProfileInclude;

/** Ikki paytning keyingisi (biri yo'q bo'lsa ikkinchisi) */
const latest = (a: Date | null, b: Date | null) => (a && b ? (a > b ? a : b) : (a ?? b));
const dateCol = (ymd: string) => new Date(`${ymd}T00:00:00Z`);

type RosterProfile = Prisma.StudentProfileGetPayload<{ include: ReturnType<typeof rosterInclude> }>;

/**
 * O'quvchilar: ustoz ularni botsiz, qo'lda kiritadi (ism, telefon, guruh). O'quvchi keyinroq botga kirib
 * telefonini ulashsa yoki shaxsiy havolasini bossa, Telegram hisobi shu yozuvga bog'lanadi.
 */
@Injectable()
export class StudentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly staff: StaffService,
    @Inject(ENV) private readonly env: Env,
    private readonly trash: TrashService,
    private readonly externalStudent: ExternalStudentService,
    private readonly notify: NotifyService,
    private readonly notices: StaffNoticeService,
  ) {}

  private inviteUrl(c: string | null) {
    return c ? `https://t.me/${this.env.BOT_USERNAME}?start=s_${c}` : null;
  }

  // ---------------- Ro'yxat ----------------

  async roster(opts: { groupId?: string; q?: string }, isTeacher: boolean): Promise<RosterRow[]> {
    const search = userSearchWhere(opts.q, { contacts: true });
    const where: Prisma.StudentProfileWhereInput = { AND: [viewFilter(opts.groupId), { user: { role: "STUDENT", ...(search ?? {}) } }] };
    const rows = await this.prisma.studentProfile.findMany({
      where,
      include: rosterInclude(new Date(Date.now() - 30 * DAY)),
      orderBy: [{ user: { firstName: "asc" } }, { user: { lastName: "asc" } }],
      take: 3000,
    });
    return rows.map((r) => this.toRow(r, isTeacher));
  }

  /** Botga kirgan har bir kishi va qo'lda kiritilgan o'quvchilar (xodimlarsiz), eng yangisi birinchi. role: faqat shu turdagilar */
  async allUsers(q: string | undefined, isTeacher: boolean, role?: AdminUserRow["role"]): Promise<AdminUserRow[]> {
    const search = userSearchWhere(q, { contacts: true });
    const rows = await this.prisma.user.findMany({
      where: {
        role: { in: role ? [role] : ["STUDENT", "PARENT"] },
        ...(search ?? {}),
      },
      orderBy: { createdAt: "desc" },
      take: 3000,
      include: {
        student: {
          select: {
            id: true,
            accessMode: true,
            ...stateSelect,
            feeUzs: true,
            group: { select: { id: true, name: true } },
            parents: { where: { status: "APPROVED" }, select: { id: true } },
            offlinePayments: { where: paidNowWhere(), select: { id: true } },
          },
        },
        subscriptions: {
          where: { status: "ACTIVE", startsAt: { lte: new Date() }, endsAt: { gt: new Date(Date.now() - AccessService.GRACE_MS) } },
          take: 1,
          select: { id: true },
        },
        _count: { select: { subscriptions: { where: paidSubscription } } },
        parentLinks: {
          where: { status: { in: ["PENDING", "APPROVED"] } },
          select: { student: { select: { id: true, user: { select: { firstName: true, lastName: true } } } } },
        },
      },
    });
    return rows.map((u) => {
      const s = u.student;
      const approvedParents = s?.parents.length ?? 0;
      const paid = s?.feeUzs === 0 || !!s?.offlinePayments.length || u.subscriptions.length > 0;
      const full = isFullAccess(s && { ...s, approvedParents, paid });
      const waiting: AdminUserRow["waiting"] =
        full || u.role !== "STUDENT"
          ? []
          : [
              ...(s?.acceptedAt ? [] : ["TEACHER" as const]),
              ...(approvedParents ? [] : ["PARENT" as const]),
              ...(paid || !isTeacher ? [] : ["PAYMENT" as const]),
            ];
      return {
        userId: u.id,
        studentId: s?.id ?? null,
        name: fullName(u),
        username: u.username,
        phone: u.phone,
        role: u.role as AdminUserRow["role"],
        telegramLinked: u.telegramId !== null,
        group: s?.group ?? null,
        state: s && u.role === "STUDENT" ? stateOf(s, u.telegramId, u._count.subscriptions > 0) : null,
        children: u.parentLinks.map((l) => fullName(l.student.user)),
        childIds: u.parentLinks.map((l) => l.student.id),
        full,
        waiting,
        paid: isTeacher ? paid : null,
        blocked: u.isBlocked,
        firstSeenAt: u.createdAt.toISOString(),
      };
    });
  }

  private toRow(r: RosterProfile, isTeacher: boolean): RosterRow {
    const present = r.attendance.filter((a) => a.status === "PRESENT" || a.status === "LATE").length;
    const subEndsAt = r.user.subscriptions[0]?.endsAt ?? null;
    return {
      studentId: r.id,
      userId: r.user.id,
      name: fullName(r.user),
      username: r.user.username,
      phone: r.user.phone,
      group: r.group ? { id: r.group.id, name: r.group.name } : null,
      state: stateOf(r, r.user.telegramId, subEndsAt !== null),
      telegramLinked: r.user.telegramId !== null,
      parents: {
        approved: r.parents.filter((p) => p.status === "APPROVED").length,
        pending: r.parents.filter((p) => p.status === "PENDING").length,
        contacts: r._count.contacts,
      },
      // Obuna (to'lov) ma'lumoti faqat egaga
      subscriptionEndsAt: isTeacher ? (subEndsAt?.toISOString() ?? null) : null,
      payState: isTeacher && r.group ? payStateOf(r, r.feeUzs).state : null,
      attendance30: { present, absent: r.attendance.filter((a) => a.status === "ABSENT").length, total: r.attendance.length },
      lastActiveAt: latest(r.user.lastBotAt, r.user.lastAppAt)?.toISOString() ?? null,
      startedOn: r.startedOn ? r.startedOn.toISOString().slice(0, 10) : null,
      accessMode: r.accessMode,
      hasAccess: r.accessMode === "FREE" || (r.accessMode === "AUTO" && ((!!subEndsAt && subEndsAt > new Date()) || !!r.group?.isActive)),
      blocked: r.user.isBlocked,
    };
  }

  // ---------------- Qo'lda kiritish ----------------

  private async mustGroup(groupId: string | null) {
    if (groupId && !(await this.prisma.group.findUnique({ where: { id: groupId }, select: { id: true } }))) throw new NotFoundException("Guruh topilmadi");
  }

  /** Bir xil telefon bilan ikki marta kiritilmasin */
  private async assertPhoneFree(phone: string | null, exceptUserId?: string) {
    const key = phoneKey(phone);
    // To'liq bo'lmagan raqam (9 raqamdan kam) boshqa o'quvchilarning raqami oxiriga tasodifan mos kelib qolmasin
    if (key.length < 9) return;
    const same = await this.prisma.user.findFirst({
      where: { role: "STUDENT", phone: { endsWith: key }, ...(exceptUserId ? { id: { not: exceptUserId } } : {}) },
      select: { firstName: true, lastName: true },
    });
    if (same) throw new ConflictException(`Bu telefon raqami bilan oʻquvchi bor: ${fullName(same)}`);
  }

  async create(actorId: string, d: StudentNewInput) {
    await this.mustGroup(d.groupId);
    const phone = normUzPhone(d.phone);
    await this.assertPhoneFree(phone);
    const inviteCode = code();
    const u = await this.prisma.user.create({
      data: {
        telegramId: null,
        firstName: d.firstName,
        lastName: d.lastName,
        nameLocked: true,
        phone,
        role: "STUDENT",
        student: {
          create: {
            parentLinkCode: randomBytes(4).toString("hex").toUpperCase(),
            inviteCode,
            groupId: d.groupId,
            mode: d.groupId ? "OFFLINE" : "ONLINE",
            acceptedAt: new Date(),
            startedOn: dateCol(d.startedOn ?? tashkentToday()),
            contacts: { create: contactRows(d.contacts) },
          },
        },
      },
      include: { student: true },
    });
    await this.prisma.auditLog.create({ data: { actorId, action: "student.create", entity: "StudentProfile", entityId: u.student!.id } });
    return { studentId: u.student!.id, inviteUrl: this.inviteUrl(inviteCode) };
  }

  /** Har qatorda bitta o'quvchi. Telefoni bor-yo'qligi yoki takrorlanishi bo'yicha hisobot qaytaradi */
  async bulkCreate(actorId: string, groupId: string | null, text: string) {
    await this.mustGroup(groupId);
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (!lines.length) throw new BadRequestException("Roʻyxat boʻsh");
    if (lines.length > 300) throw new BadRequestException("Bir martada koʻpi bilan 300 ta oʻquvchi");
    const added: string[] = [];
    const skipped: { line: string; reason: string }[] = [];
    for (const line of lines) {
      const p = parseStudentLine(line);
      if (!p) {
        skipped.push({ line, reason: "Ism topilmadi" });
        continue;
      }
      try {
        const { parentPhone, ...student } = p;
        const contacts = parentPhone ? [{ relation: "Ota-ona" as const, name: null, phone: parentPhone }] : [];
        await this.create(actorId, { ...student, contacts, groupId, startedOn: null });
        added.push([p.firstName, p.lastName].filter(Boolean).join(" "));
      } catch (e) {
        skipped.push({ line, reason: e instanceof Error ? e.message : "Xato" });
      }
    }
    return { added: added.length, skipped };
  }

  async update(actorId: string, studentId: string, d: StudentUpdateInput) {
    const sp = await this.prisma.studentProfile.findUnique({ where: { id: studentId }, include: { user: true } });
    if (!sp) throw new NotFoundException("Oʻquvchi topilmadi");
    if (d.groupId !== undefined) await this.mustGroup(d.groupId);
    const phone = d.phone !== undefined ? normUzPhone(d.phone) : undefined;
    if (phone) await this.assertPhoneFree(phone, sp.userId);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: sp.userId },
        data: {
          ...(d.firstName ? { firstName: d.firstName, nameLocked: true } : {}),
          ...(d.lastName !== undefined ? { lastName: d.lastName, nameLocked: true } : {}),
          ...(phone !== undefined ? { phone } : {}),
        },
      }),
      ...(d.groupId !== undefined
        ? [
            this.prisma.studentProfile.update({
              where: { id: studentId },
              // Guruhga birinchi marta qo'shilganda o'qish boshlangan sana bugun (keyin ustoz o'zgartira oladi)
              data: {
                groupId: d.groupId,
                mode: d.groupId ? "OFFLINE" : "ONLINE",
                acceptedAt: new Date(),
                ...(d.groupId ? notFinished : {}),
                ...(d.groupId && !sp.startedOn && !d.startedOn ? { startedOn: dateCol(tashkentToday()) } : {}),
              },
            }),
          ]
        : []),
      ...(d.startedOn !== undefined
        ? [this.prisma.studentProfile.update({ where: { id: studentId }, data: { startedOn: d.startedOn ? dateCol(d.startedOn) : null } })]
        : []),
    ]);
    await this.prisma.auditLog.create({ data: { actorId, action: "student.update", entity: "StudentProfile", entityId: studentId, meta: d as object } });
    return { ok: true };
  }

  /**
   * O'quvchini butunlay o'chirish: barcha natijalari, davomati, to'lovlari bilan.
   * Botga kirgan o'quvchi uchun faqat ega (TEACHER) va aniq tasdiq bilan (force). U qayta kirsa, bo'sh hisob ochiladi.
   */
  async remove(actorId: string, studentId: string, opts: { force: boolean; isTeacher: boolean }) {
    const sp = await this.prisma.studentProfile.findUnique({
      where: { id: studentId },
      include: { user: { select: { id: true, telegramId: true, firstName: true, lastName: true, role: true } } },
    });
    if (!sp) throw new NotFoundException("Oʻquvchi topilmadi");
    if (STAFF_ROLES.includes(sp.user.role)) throw new ConflictException("Xodimni bu yerdan oʻchirib boʻlmaydi");
    // To'lov tarixi bor yoki botdan foydalanayotgan o'quvchini faqat ega, ismini yozib tasdiqlagach (force) o'chiradi.
    // To'lovlar yozuvi o'chadi, lekin jami summa audit jurnalida qoladi (kim, qachon, qancha)
    const [paid, offline] = await Promise.all([
      this.prisma.payment.aggregate({ where: { userId: sp.user.id, status: "APPROVED" }, _count: true, _sum: { amountUzs: true } }),
      this.prisma.offlinePayment.aggregate({ where: { studentId }, _count: true, _sum: { amountUzs: true } }),
    ]);
    const hasMoney = paid._count + offline._count > 0;
    if ((hasMoney || sp.user.telegramId !== null) && !(opts.force && opts.isTeacher))
      throw new ConflictException(opts.isTeacher ? "Oʻchirishni tasdiqlang: oʻquvchining ismini yozing" : "Bu oʻquvchini faqat ustoz oʻchira oladi");
    // Korzinkaga: natijalari, davomati, to'lovlari bilan saqlanadi, istalgan payt tiklanadi
    await this.trash.remove({ kind: "STUDENT", id: sp.user.id, title: fullName(sp.user), actorId });
    if (sp.user.telegramId !== null) await this.prisma.pendingParent.deleteMany({ where: { telegramId: sp.user.telegramId } });
    await this.prisma.auditLog.create({
      data: {
        actorId,
        action: "student.delete",
        entity: "StudentProfile",
        entityId: studentId,
        meta: {
          name: fullName(sp.user),
          payments: { online: paid._count, onlineUzs: paid._sum.amountUzs ?? 0, offline: offline._count, offlineUzs: offline._sum.amountUzs ?? 0 },
        },
      },
    });
    return { ok: true };
  }

  /** view: faol (30 kun) — navbat; eski; arxiv. total har doim navbatdagi (faol) son */
  async newcomers(view: InboxView = "active", money = false): Promise<NewcomersResult> {
    const [active, old, archive, rows] = await Promise.all([
      this.prisma.studentProfile.count({ where: viewWhere("active") }),
      this.prisma.studentProfile.count({ where: viewWhere("old") }),
      this.prisma.studentProfile.count({ where: viewWhere("archive") }),
      this.newcomerRows(viewWhere(view), money),
    ]);
    return { total: active, counts: { active, old, archive }, rows };
  }

  /** Ro'yxat 300 ta bilan cheklangan; haqiqiy son newcomers()'da */
  private async newcomerRows(where: Prisma.StudentProfileWhereInput, money: boolean): Promise<NewcomerRow[]> {
    const rows = await this.prisma.studentProfile.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 300,
      select: {
        id: true,
        createdAt: true,
        archivedAt: true,
        parents: { select: { status: true } },
        invitedGroup: { select: { id: true, name: true } },
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            username: true,
            phone: true,
            photoUrl: true,
            isBlocked: true,
            nameLocked: true,
            lastAppAt: true,
            lastBotAt: true,
            createdAt: true,
            _count: {
              select: { lessonProgress: { where: { completedAt: { not: null } } }, attempts: { where: { status: { not: "IN_PROGRESS" } } }, essays: true },
            },
          },
        },
      },
    });
    const { matchesFor, dupsOf } = await mergeFinder(this.prisma, money);
    return rows.map((r) => ({
      studentId: r.id,
      userId: r.user.id,
      name: fullName(r.user),
      username: r.user.username,
      phone: r.user.phone,
      photoUrl: r.user.photoUrl,
      createdAt: r.createdAt.toISOString(),
      lastSeenAt: lastSeen(r.user).toISOString(),
      archivedAt: r.archivedAt?.toISOString() ?? null,
      duplicateOf: dupsOf(r.id, r.user),
      parentStatus: r.parents.some((p) => p.status === "APPROVED") ? "APPROVED" : r.parents.some((p) => p.status === "PENDING") ? "PENDING" : "NONE",
      invitedGroup: r.invitedGroup,
      activity: { lessons: r.user._count.lessonProgress, tests: r.user._count.attempts, essays: r.user._count.essays },
      nameConfirmed: r.user.nameLocked,
      matches: matchesFor(fullName(r.user)),
    }));
  }

  /**
   * Tasdiqlangan botdagi o'quvchi va ustoz keyin qo'lda kiritgan yozuv bir xil ismli bo'lsa: takroriy.
   * Tasdiqlanmaganlar Inbox'da (newcomers) o'z takliflari bilan chiqadi, bu yerga tushmaydi.
   */
  async duplicates(): Promise<DuplicateRow[]> {
    const sel = {
      id: true,
      group: { select: { name: true } },
      user: { select: { firstName: true, lastName: true, username: true, phone: true } },
      parents: { where: { status: { in: ["PENDING", "APPROVED"] } }, select: { status: true } },
      _count: { select: { attendance: true } },
    } satisfies Prisma.StudentProfileSelect;
    const [bots, placeholders] = await Promise.all([
      this.prisma.studentProfile.findMany({
        where: { acceptedAt: { not: null }, user: { role: "STUDENT", telegramId: { not: null }, isBlocked: false } },
        select: sel,
      }),
      this.prisma.studentProfile.findMany({ where: { user: { role: "STUDENT", telegramId: null, isBlocked: false } }, select: sel }),
    ]);
    const rows: (DuplicateRow & { score: number })[] = [];
    for (const b of bots) {
      const best = placeholders
        .map((p) => ({ p, score: nameMatchScore(fullName(b.user), fullName(p.user)) }))
        .filter((m) => m.score >= NAME_MATCH_THRESHOLD)
        .sort((x, y) => y.score - x.score)[0];
      if (!best) continue;
      rows.push({
        score: best.score,
        student: {
          id: b.id,
          name: fullName(b.user),
          username: b.user.username,
          phone: b.user.phone,
          groupName: b.group?.name ?? null,
          parentStatus: b.parents.some((p) => p.status === "APPROVED") ? "APPROVED" : b.parents.length ? "PENDING" : "NONE",
        },
        placeholder: { id: best.p.id, name: fullName(best.p.user), groupName: best.p.group?.name ?? null, attendance: best.p._count.attendance },
      });
    }
    // Bitta yozuvga eng mos keladigan hisob qoladi: «Farzona» va «Farzona Hazratqulova» ikkalasi bitta yozuvga taklif qilinmasin
    const byPlaceholder = new Map<string, (typeof rows)[number]>();
    for (const r of rows) if ((byPlaceholder.get(r.placeholder.id)?.score ?? -1) < r.score) byPlaceholder.set(r.placeholder.id, r);
    return [...byPlaceholder.values()].sort((a, b) => a.student.name.localeCompare(b.student.name)).map(({ score: _s, ...r }) => r);
  }

  /** Ustoz hali ko'rib chiqmagan, bloklanmagan o'quvchi. Keyin ota-ona bo'lib chiqqan hisob guruhga qo'shilmasligi uchun rol ham tekshiriladi */
  async isAwaitingReview(studentId: string) {
    return (await this.prisma.studentProfile.count({ where: { id: studentId, acceptedAt: null, user: { isBlocked: false, role: "STUDENT" } } })) > 0;
  }

  /** Ustozga boradigan xabar: kimligi, ro'yxatdagi mos yozuvlar va bir bosishda hal qilish tugmalari */
  async reviewCard(studentId: string): Promise<{ text: string; rich: string; keyboard: Keyboard } | null> {
    const sp = await this.prisma.studentProfile.findUnique({
      where: { id: studentId },
      select: {
        user: { select: { firstName: true, lastName: true, username: true, phone: true } },
        invitedGroup: { select: { id: true, name: true, isActive: true } },
        parents: { where: { status: { in: ["PENDING", "APPROVED"] } }, select: { status: true, parent: { select: { firstName: true, lastName: true } } } },
      },
    });
    if (!sp) return null;
    const name = fullName(sp.user);
    const invited = sp.invitedGroup;
    const [{ matchesFor }, groups] = await Promise.all([mergeFinder(this.prisma, false), reviewGroups(this.prisma, invited)]);
    const matches = matchesFor(name);
    const parents = sp.parents.map((p) => `${fullName(p.parent)} (${p.status === "APPROVED" ? "tasdiqlangan" : "kutilmoqda"})`).join(", ");
    const text = [
      `🆕 <b>Yangi oʻquvchi: ${esc(name)}</b>`,
      sp.user.username && `Telegram: @${esc(sp.user.username)}`,
      sp.user.phone && `Telefon: ${esc(sp.user.phone)}`,
      invited && `Qaysi havoladan: «${esc(invited.name)}» guruhi`,
      `Ota-ona: ${parents ? esc(parents) : "ulanmagan"}`,
      matches.length ? "\nRoʻyxatingizda shunga oʻxshash ism bor. Oʻsha odam boʻlsa, «Bogʻlash»ni bosing." : "\nRoʻyxatingizda bunday ism topilmadi.",
    ]
      .filter(Boolean)
      .join("\n");
    const rich = staffCardHtml({
      title: "🆕 Yangi oʻquvchi",
      subject: esc(name),
      rows: [
        ["Telegram", sp.user.username && `@${esc(sp.user.username)}`],
        ["Telefon", sp.user.phone && esc(sp.user.phone)],
        ["Qaysi havoladan", invited && `«${esc(invited.name)}» guruhi`],
        ["Ota-ona", parents ? esc(parents) : "ulanmagan"],
      ],
      notes: [
        matches.length ? "Roʻyxatingizda shunga oʻxshash ism bor. Oʻsha odam boʻlsa, <b>«Bogʻlash»</b>ni bosing." : "Roʻyxatingizda bunday ism topilmadi.",
      ],
      footer: "Guruhni tanlang yoki oʻquvchini bogʻlang",
    });
    const groupButtons = groups.map((g) => ({ text: `➕ ${g.name}`, data: `st:g:${studentId}:${g.id}` }));
    const keyboard: Keyboard = [
      ...matches.map((m) => [
        { text: `🔗 Bogʻlash: ${m.name}${m.groupName ? ` · ${m.groupName}` : ""}`, data: `c|st:l:${studentId}:${m.studentId}`, style: "primary" as const },
      ]),
      ...Array.from({ length: Math.ceil(groupButtons.length / 2) }, (_, i) => groupButtons.slice(i * 2, i * 2 + 2)),
      [
        { text: "👤 Guruhsiz qoldirish", data: `st:o:${studentId}` },
        { text: "🚫 Begona", data: `c|st:b:${studentId}`, style: "danger" },
      ],
    ];
    return { text, rich, keyboard };
  }

  /** Hisob egasi hali ko'rib chiqilmagan o'quvchimi (o'zgarishlar haqida ustozga alohida xabar yuborilmaydi) */
  async isUserAwaitingReview(userId: string) {
    return (await this.prisma.studentProfile.count({ where: { userId, acceptedAt: null } })) > 0;
  }

  /** O'quvchi ismini yozdi: ustoz hali ko'rib chiqmagan bo'lsa, xabar beriladi */
  async alertNamed(userId: string) {
    const sp = await this.prisma.studentProfile.findUnique({ where: { userId }, select: { id: true } });
    if (!sp || !(await this.isAwaitingReview(sp.id))) return;
    // Ustozni qayta-qayta bezovta qilmaslik: arxivdagi o'quvchi va kartasi allaqachon yuborilgan (hali hal qilinmagan) o'quvchi uchun yangi xabar yo'q
    const [archived, sent] = await Promise.all([
      this.prisma.studentProfile.count({ where: { id: sp.id, archivedAt: { not: null } } }),
      this.prisma.staffNotice.count({ where: { kind: "st", refId: sp.id } }),
    ]);
    if (archived || sent) return;
    const card = await this.reviewCard(sp.id);
    if (card) await this.staff.alertOwners(card.text, card.keyboard, card.rich, { kind: "st", refId: sp.id });
  }

  /** Yangi o'quvchi kartasi hal qilindi: ustozlar chatidan olib tashlanadi. name berilmasa bazadan olinadi */
  private async clearNotice(studentId: string, result: string, name?: string) {
    const n =
      name ?? (await this.prisma.studentProfile.findUnique({ where: { id: studentId }, select: { user: true } }).then((p) => (p ? fullName(p.user) : "")));
    await this.notices.clear("st", studentId, result, `🆕 Yangi oʻquvchi: <b>${esc(n ?? "")}</b>`);
  }

  /** Ustoz: botdan kirgan o'quvchi o'zi kiritgan yozuvdagi odam ekanini tasdiqladi */
  async linkToPlaceholder(actorId: string, studentId: string, placeholderStudentId: string) {
    const [real, placeholder] = await Promise.all(
      [studentId, placeholderStudentId].map((id) =>
        this.prisma.studentProfile.findUnique({
          where: { id },
          select: { user: { select: { id: true, role: true, telegramId: true, firstName: true, lastName: true } } },
        }),
      ),
    );
    if (!real || !placeholder) throw new NotFoundException("Oʻquvchi topilmadi");
    if (real.user.role !== "STUDENT" || real.user.telegramId === null) throw new BadRequestException("Bu oʻquvchi botga kirmagan");
    if (placeholder.user.role !== "STUDENT" || placeholder.user.telegramId !== null)
      throw new ConflictException("Bu yozuv allaqachon boshqa Telegram hisobiga ulangan");
    await this.mergeInto(placeholder.user.id, real.user.id, actorId);
    await this.clearNotice(studentId, `🔗 ${fullName(placeholder.user)} bilan birlashtirildi`, fullName(real.user));
    return { ok: true, name: fullName(placeholder.user) };
  }

  /**
   * Bitta o'quvchining ikkinchi Telegram hisobi (`dropStudentId`) `studentId` ga qo'shiladi: natijalar, davomat,
   * to'lovlar va ota-onalar bitta joyda. Ikkinchi hisob o'chadi; u bilan botga kirsa yangi o'quvchi bo'lib chiqadi.
   */
  async mergeTelegramDuplicate(actorId: string, studentId: string, dropStudentId: string) {
    if (studentId === dropStudentId) throw new BadRequestException("Bir xil hisob");
    const [keep, drop] = await Promise.all(
      [studentId, dropStudentId].map((id) =>
        this.prisma.studentProfile.findUnique({
          where: { id },
          select: { id: true, user: { select: { id: true, role: true, telegramId: true, firstName: true, lastName: true } } },
        }),
      ),
    );
    if (!keep || !drop) throw new NotFoundException("Oʻquvchi topilmadi");
    if ([keep, drop].some((s) => s.user.role !== "STUDENT" || s.user.telegramId === null))
      throw new BadRequestException("Ikkala hisob ham botga kirgan oʻquvchi boʻlishi kerak");
    await this.prisma.$transaction(async (tx) => {
      const bin = { trash: this.trash, actorId };
      const lost = await mergeDuplicate(tx, { userId: keep.user.id, studentId: keep.id }, { userId: drop.user.id, studentId: drop.id }, bin);
      await tx.auditLog.create({
        data: {
          actorId,
          action: "student.merge_duplicate",
          entity: "StudentProfile",
          entityId: keep.id,
          meta: { from: drop.id, telegramId: String(drop.user.telegramId), ...(lost.attendance.length ? lost : {}) },
        },
      });
    });
    return { ok: true, name: fullName(drop.user) };
  }

  /** Ustoz ko'rib chiqdi: guruhga qo'shadi (groupId) yoki guruhsiz qoldiradi (null) */
  async accept(actorId: string, studentId: string, groupId: string | null) {
    if (groupId) {
      const g = await this.prisma.group.findUnique({ where: { id: groupId }, select: { isActive: true } });
      if (!g?.isActive) throw new NotFoundException("Guruh topilmadi");
    }
    const { count } = await this.prisma.studentProfile.updateMany({
      where: { id: studentId },
      data: { acceptedAt: new Date(), archivedAt: null, invitedGroupId: null, ...(groupId ? { groupId, mode: "OFFLINE" as const, ...notFinished } : {}) },
    });
    if (!count) throw new NotFoundException("Oʻquvchi topilmadi");
    if (groupId) await fillStartedOn(this.prisma, [studentId]);
    await this.prisma.auditLog.create({ data: { actorId, action: "student.accept", entity: "StudentProfile", entityId: studentId, meta: { groupId } } });
    const group = groupId ? (await this.prisma.group.findUnique({ where: { id: groupId }, select: { name: true } }))?.name : null;
    await this.clearNotice(studentId, group ? `✅ ${group} guruhiga qoʻshildi` : "✅ Guruhsiz qoldirildi");
    return { ok: true };
  }

  /** Navbatdan arxivga olish (on) yoki qaytarish. O'chirilmaydi; ko'rib chiqilmagan o'quvchi bo'lib qoladi */
  async setArchived(actorId: string, studentId: string, on: boolean) {
    const { count } = await this.prisma.studentProfile.updateMany({
      where: { id: studentId, acceptedAt: null, archivedAt: on ? null : { not: null } },
      data: { archivedAt: on ? new Date() : null },
    });
    if (!count) return false;
    await this.prisma.auditLog.create({
      data: { actorId, action: on ? "student.archive" : "student.unarchive", entity: "StudentProfile", entityId: studentId },
    });
    if (on) await this.clearNotice(studentId, "🗄 Arxivga olindi");
    return true;
  }

  /** Ilovaga kirish rejimi: AUTO (obuna/guruh), FREE (bepul ochiq), CLOSED (yopiq) */
  async setAccess(actorId: string, studentId: string, mode: "AUTO" | "FREE" | "CLOSED") {
    const { count } = await this.prisma.studentProfile.updateMany({ where: { id: studentId }, data: { accessMode: mode } });
    if (!count) throw new NotFoundException("Oʻquvchi topilmadi");
    await this.prisma.auditLog.create({ data: { actorId, action: "student.access", entity: "StudentProfile", entityId: studentId, meta: { mode } } });
    return { ok: true };
  }

  /** Bloklangan o'quvchi ilovani ocha olmaydi (tokeni ham darhol ishlamay qoladi) */
  async setBlocked(actorId: string, studentId: string, blocked: boolean, reason: string | null) {
    const sp = await this.prisma.studentProfile.findUnique({ where: { id: studentId }, select: { userId: true, user: { select: { role: true } } } });
    if (!sp) throw new NotFoundException("Oʻquvchi topilmadi");
    // Ustozni (egani) yordamchi bloklay olmaydi: aks holda u platformaga kirolmay qoladi
    if (blocked && sp.user.role === "TEACHER" && !(await this.prisma.user.count({ where: { id: actorId, role: "TEACHER" } })))
      throw new ForbiddenException("Ustozni bloklab boʻlmaydi");
    await this.prisma.user.update({ where: { id: sp.userId }, data: { isBlocked: blocked, blockedReason: blocked ? reason : null } });
    await this.prisma.auditLog.create({
      data: { actorId, action: blocked ? "student.block" : "student.unblock", entity: "StudentProfile", entityId: studentId, meta: { reason } },
    });
    if (blocked) await this.clearNotice(studentId, "🚫 Bloklandi");
    return { ok: true };
  }

  async resetInvite(studentId: string) {
    const sp = await this.prisma.studentProfile.findUnique({ where: { id: studentId }, include: { user: { select: { telegramId: true } } } });
    if (!sp) throw new NotFoundException("Oʻquvchi topilmadi");
    if (sp.user.telegramId !== null) throw new ConflictException("Oʻquvchi allaqachon botga ulangan");
    const c = code();
    await this.prisma.studentProfile.update({ where: { id: studentId }, data: { inviteCode: c } });
    return { inviteUrl: this.inviteUrl(c) };
  }

  // ---------------- Bitta o'quvchi: hammasi bitta joyda ----------------

  async detail(studentId: string, isTeacher: boolean): Promise<StudentDetail> {
    const month = currentMonth();
    const sp = await this.prisma.studentProfile.findUnique({
      where: { id: studentId },
      include: {
        ...rosterInclude(new Date(Date.now() - 30 * DAY)),
        parents: { orderBy: { createdAt: "asc" }, include: { parent: { select: { firstName: true, lastName: true } } } },
        contacts: contactsInclude,
        invitedGroup: { select: { id: true, name: true } },
      },
    });
    if (!sp || !sp.user) throw new NotFoundException("Oʻquvchi topilmadi");
    const userId = sp.user.id;
    const months = [0, 1, 2, 3, 4, 5].map((i) => {
      const d = new Date(`${month}-15T00:00:00Z`);
      d.setUTCMonth(d.getUTCMonth() - i);
      return d.toISOString().slice(0, 7);
    });
    const [attendance, counts, offline, payments, lessons, attempts, essays, opened] = await Promise.all([
      this.prisma.attendance.findMany({ where: { studentId }, orderBy: { date: "desc" }, take: 30, include: { group: { select: { name: true } } } }),
      this.prisma.attendance.groupBy({ by: ["status"], where: { studentId }, _count: true }),
      isTeacher ? this.prisma.offlinePayment.findMany({ where: { studentId }, ...payStateSelect.offlinePayments }) : Promise.resolve([]),
      isTeacher
        ? this.prisma.payment.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 10, include: { plan: { select: { name: true } } } })
        : Promise.resolve([]),
      this.prisma.lessonProgress.count({ where: { userId, completedAt: { not: null } } }),
      this.prisma.attempt.findMany({
        where: { userId, status: { in: ["SUBMITTED", "EXPIRED"] } },
        orderBy: { finishedAt: "desc" },
        take: 50,
        include: { test: { select: { title: true, type: true } } },
      }),
      this.prisma.essay.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: 10,
        include: { reviews: { select: { source: true, totalScore: true } } },
      }),
      // Dars ochilganda updatedAt yangilanadi (content.service): oxirgi ochilgan darslar
      this.prisma.lessonProgress.findMany({
        where: { userId },
        orderBy: { updatedAt: "desc" },
        take: 15,
        select: { lessonId: true, updatedAt: true, completedAt: true, lesson: { select: { title: true, topic: { select: { title: true } } } } },
      }),
    ]);
    const sub = await this.prisma.subscription.findFirst({
      where: { userId, status: "ACTIVE", endsAt: { gt: new Date() } },
      orderBy: { endsAt: "desc" },
      include: { plan: { select: { name: true } } },
    });
    // Oldindan to'langan davrlar ham ko'rinadi: xato kiritilgani bo'lsa, ustoz shu yerdan qaytara oladi
    const futureMonths = offline.map((x) => x.month).filter((m) => m > month);
    const percents = attempts.map((a) => pct(a.score, a.maxScore));
    const groupFeeUzs = isTeacher && sp.group ? effectiveFee(sp.group.monthlyFeeUzs, await defaultMonthlyFee(this.prisma)) : null;
    const row = this.toRow({ ...sp, parents: sp.parents.filter((p) => p.status !== "REJECTED") } as unknown as RosterProfile, isTeacher);
    return {
      ...row,
      createdAt: sp.createdAt.toISOString(),
      blockedReason: sp.user.blockedReason,
      invitedGroup: sp.acceptedAt ? null : sp.invitedGroup,
      info: infoView(sp),
      externalResults: await this.externalStudent.forStudent(studentId, 20),
      activity: {
        botJoinedAt: sp.user.botJoinedAt?.toISOString() ?? null,
        lastBotAt: sp.user.lastBotAt?.toISOString() ?? null,
        lastAppAt: sp.user.lastAppAt?.toISOString() ?? null,
        lessons: opened.map((l) => ({
          lessonId: l.lessonId,
          title: l.lesson.title,
          topicTitle: l.lesson.topic.title,
          openedAt: l.updatedAt.toISOString(),
          completedAt: l.completedAt?.toISOString() ?? null,
        })),
      },
      inviteUrl: sp.user.telegramId === null ? this.inviteUrl(sp.inviteCode) : null,
      parentInviteUrl: `https://t.me/${this.env.BOT_USERNAME}?start=p_${sp.parentLinkCode}`,
      parentList: sp.parents.map((p) => ({ id: p.id, name: fullName(p.parent), phone: p.phone, relation: p.relation, status: p.status })),
      attendance: {
        counts: Object.fromEntries(ATTENDANCE_STATUSES.map((s) => [s, counts.find((c) => c.status === s)?._count ?? 0])) as Record<
          AttendanceStatusName,
          number
        >,
        recent: attendance.map((a) => ({
          date: a.date.toISOString().slice(0, 10),
          status: a.status,
          grade: a.grade,
          note: a.note,
          reason: reasonOf(a),
          groupName: a.group?.name ?? null,
        })),
      },
      billing: isTeacher
        ? {
            // Qo'shilgan oydan oldingilari ko'rsatilmaydi (o'shanda hali o'quvchi bo'lmagan)
            offlineMonths: sp.group
              ? [...futureMonths, ...months]
                  .filter(
                    (m) => m >= (sp.startedOn ? sp.startedOn.toISOString().slice(0, 7) : currentMonth(sp.createdAt)) || offline.some((x) => x.month === m),
                  )
                  .map((m) => {
                    const p = monthPayment(offline, m);
                    const e = p && effective(p);
                    return {
                      month: m,
                      paid: !!p,
                      amountUzs: p?.amountUzs ?? null,
                      note: p?.note ?? null,
                      paymentMonth: p?.month ?? null,
                      period: e ? periodLabel(e.start, e.end) : null,
                      rest: p ? paymentRest(p, sp.feeUzs ?? groupFeeUzs) : null,
                    };
                  })
              : [],
            ownFeeUzs: sp.feeUzs,
            groupFeeUzs,
            debt: sp.group ? studentDebt(sp, sp.feeUzs ?? groupFeeUzs) : null,
            subscription: sub ? { planName: sub.plan.name, endsAt: sub.endsAt.toISOString() } : null,
            payments: payments.map(appPaymentView),
            cancelledMonths: await cancelledMonths(this.prisma, studentId),
          }
        : null,
      stats: {
        lessonsCompleted: lessons,
        testsTaken: attempts.length,
        averagePercent: percents.length ? Math.round(percents.reduce((s, x) => s + x, 0) / percents.length) : null,
        recentAttempts: attempts.slice(0, 10).map((a) => ({
          id: a.id,
          title: a.test.title,
          type: a.test.type,
          percent: pct(a.score, a.maxScore),
          score: a.score ?? 0,
          maxScore: a.maxScore ?? 0,
          finishedAt: (a.finishedAt ?? a.startedAt).toISOString(),
        })),
        essays: essays.map((e) => {
          const r = e.reviews.find((x) => x.source === "TEACHER") ?? e.reviews[0];
          return { id: e.id, prompt: e.prompt, mode: e.mode, status: e.status, score: r ? r.totalScore : null, createdAt: e.createdAt.toISOString() };
        }),
      },
    };
  }

  // ---------------- Telegram hisobini bog'lash ----------------

  /** Bot: o'quvchi shaxsiy havolani bosdi */
  async claimByInvite(
    c: string,
    from: TelegramProfile,
  ): Promise<{ status: "claimed" | "staff" | "parent" | "used" | "busy" | "invalid"; name?: string; groupName?: string }> {
    const sp = await this.prisma.studentProfile.findUnique({ where: { inviteCode: c }, include: { user: true, group: { select: { name: true } } } });
    if (!sp) return { status: "invalid" };
    if (sp.user.telegramId !== null)
      return { status: sp.user.telegramId === BigInt(from.id) ? "claimed" : "used", name: fullName(sp.user), groupName: sp.group?.name };
    const existing = await this.prisma.user.findUnique({ where: { telegramId: BigInt(from.id) } });
    if (existing?.role === "PARENT") return { status: "parent" };
    if (existing && existing.role !== "STUDENT") return { status: "staff" };
    if (existing && (await belongsToOther(this.prisma, existing, sp.user))) {
      await this.staff.alertOwners(
        `⚠️ <b>${esc(fullName(sp.user))}</b>ning shaxsiy havolasi <b>${esc(fullName(existing))}</b> ulangan Telegramʼdan ochildi. Bogʻlanmadi: bular boshqa-boshqa oʻquvchi koʻrinadi. Bir odam boʻlsa, ikkalasining ismini bir xil qiling, keyin havolani qayta ochsin.`,
      );
      return { status: "busy", name: fullName(existing) };
    }
    if (existing) await this.mergeInto(sp.userId, existing.id);
    else {
      const now = new Date();
      await this.prisma.user.update({
        where: { id: sp.userId },
        data: { telegramId: BigInt(from.id), username: from.username ?? null, botJoinedAt: now, lastBotAt: now },
      });
      await this.prisma.studentProfile.update({ where: { id: sp.id }, data: { inviteCode: null } });
    }
    await this.staff.alertOwners(
      `🔗 Siz kiritgan <b>${esc(fullName(sp.user))}</b> botga ulandi (shaxsiy havola orqali)${sp.group ? ` · ${esc(sp.group.name)}` : ""}`,
    );
    return { status: "claimed", name: fullName(sp.user), groupName: sp.group?.name };
  }

  /** Botda telefon ulashildi: shu raqam bilan qo'lda kiritilgan o'quvchi bo'lsa, hisoblar birlashtiriladi */
  async claimByPhone(userId: string, phone: string) {
    const key = phoneKey(phone);
    if (key.length < 9) return false;
    const rows = await this.prisma.user.findMany({ where: { role: "STUDENT", phone: { endsWith: key }, id: { not: userId } } });
    // Raqam to'liq mos (davlat kodi bilan) va bitta o'quvchiniki bo'lsin (Telegram'ga ulangani ham sanaladi): aks holda ustoz hal qiladi
    const [placeholder, second] = rows.filter((r) => normUzPhone(r.phone) === normUzPhone(phone));
    if (!placeholder || second || placeholder.telegramId !== null) return false;
    const me = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true, firstName: true, lastName: true, nameLocked: true },
    });
    if (me?.role !== "STUDENT" || (await belongsToOther(this.prisma, me, placeholder))) return false;
    // via: "phone" — ilova keyin "Bu sizmisiz?" deb so'raydi (claim-check.ts): raqam boshqa odamniki bo'lishi mumkin
    await this.mergeInto(placeholder.id, userId, userId, "phone");
    const sp = await this.prisma.studentProfile.findUnique({ where: { userId }, select: { id: true } });
    if (sp) await this.clearNotice(sp.id, "🔗 Telefon raqami boʻyicha roʻyxatdagi yozuvga ulandi", fullName(placeholder));
    await this.staff.alertOwners(`🔗 Siz kiritgan <b>${esc(fullName(placeholder))}</b> botga ulandi (telefon raqami orqali)`);
    return true;
  }

  /**
   * Qo'lda kiritilgan yozuvni (placeholder) haqiqiy Telegram hisobiga ko'chiradi: guruh, davomat,
   * offline to'lovlar, ota-onalar, ism-familiya (ustoz yozgani) va telefon. So'ng placeholder o'chiriladi.
   */
  private async mergeInto(placeholderUserId: string, realUserId: string, actorId = realUserId, via?: "phone") {
    const bin = { trash: this.trash, actorId };
    const graded = await this.prisma.$transaction(async (tx) => {
      const ph = await tx.user.findUniqueOrThrow({ where: { id: placeholderUserId }, include: { student: true } });
      const real = await tx.user.findUniqueOrThrow({ where: { id: realUserId }, include: { student: true } });
      const ps = ph.student!;
      let rs = real.student;
      if (!rs) rs = await tx.studentProfile.create({ data: { userId: real.id, parentLinkCode: randomBytes(4).toString("hex").toUpperCase() } });

      const attendance = await moveRecords(tx, ps.id, rs.id, bin);
      // Obuna/to'lovlar (ustoz qo'lda bergan bo'lishi mumkin)
      await tx.subscription.updateMany({ where: { userId: ph.id }, data: { userId: real.id } });
      // Esselar, offline test natijalari, to'lov eslatmalari
      const movedGraded = await moveStudentWork(tx, { userId: ph.id, studentId: ps.id }, { userId: real.id, studentId: rs.id }, bin);
      await tx.payment.updateMany({ where: { userId: ph.id }, data: { userId: real.id } });

      // Ustoz qo'ygan kirish rejimi (ochiq/yopiq) va blok ham ko'chadi
      const place = await mergedPlace(tx, ps, rs);
      await tx.studentProfile.update({
        where: { id: rs.id },
        data: {
          ...place,
          acceptedAt: rs.acceptedAt ?? ps.acceptedAt ?? new Date(), // ustoz o'zi kiritgan yozuv: ko'rib chiqilgan
          feeUzs: ps.feeUzs ?? rs.feeUzs,
          ...(place.groupId ? notFinished : ps.finishedAt ? { finishedAt: ps.finishedAt, finishedGroupId: ps.finishedGroupId } : {}),
          ...(ps.accessMode !== "AUTO" ? { accessMode: ps.accessMode } : {}),
        },
      });
      await tx.user.delete({ where: { id: ph.id } });
      await this.trash.repoint(tx, [
        [ps.id, rs.id],
        [ph.id, real.id],
      ]);
      await keepParentCode(tx, ps, rs);
      await tx.user.update({
        where: { id: real.id },
        data: {
          firstName: ph.firstName,
          lastName: ph.lastName,
          nameLocked: true,
          ...(ph.phone && !real.phone ? { phone: ph.phone } : {}),
          ...(ph.isBlocked ? { isBlocked: true, blockedReason: ph.blockedReason } : {}),
        },
      });
      await tx.auditLog.create({
        data: {
          actorId,
          action: "student.claim",
          entity: "StudentProfile",
          entityId: rs.id,
          meta: { from: ps.id, ...(via ? { via } : {}), ...(attendance.length ? { attendance } : {}) },
        },
      });
      return movedGraded;
    });
    // Ustoz baholagan esselar haqida xabar: botga ulanmagan paytda bormagan edi
    if (graded) {
      const u = await this.prisma.user.findUnique({ where: { id: realUserId }, select: { telegramId: true } });
      const app = this.env.MINIAPP_URL?.replace(/\/$/, "");
      await this.notify.sendWithButton(
        u?.telegramId ?? null,
        `📝 <b>Ustozingiz ${graded} ta essengizni tekshirgan</b>\nBall, izohlar va varaqlaringizni ilovada koʻring.`,
        app ? { text: "Esselarim", webAppUrl: `${app}/essays` } : undefined,
      );
    }
  }
}
