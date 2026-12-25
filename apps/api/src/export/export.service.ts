import { Injectable } from "@nestjs/common";
import type { Prisma } from "@onatili/db";
import { ATTENDANCE_LABELS, daysBetween, monthIncome, monthLabel, periodLabel, placeLabel, type AppMoney, type GroupMoney } from "@onatili/shared";
import { appMoney, appMoneySelect, groupMoney, groupMoneySelect } from "../billing/month-income";
import { effective } from "../billing/offline-period";
import { PrismaService } from "../prisma/prisma.service";
import { paidSubscription, stateOf } from "../students/student-state";
import { buildXlsx, type Sheet } from "./xlsx";

const fullName = (u: { firstName: string; lastName: string | null } | null | undefined) => (u ? [u.firstName, u.lastName].filter(Boolean).join(" ") : "");
const TZ_MS = 5 * 3600 * 1000; // Toshkent, UTC+5 (yozgi vaqt yo'q)
/** "2026-11-09 14:05" Toshkent vaqti bo'yicha */
const dt = (d: Date | null | undefined) => (d ? new Date(d.getTime() + TZ_MS).toISOString().slice(0, 16).replace("T", " ") : "");
/** Sana ustuni (@db.Date): vaqtsiz */
const day = (d: Date) => d.toISOString().slice(0, 10);
const yesNo = (b: boolean) => (b ? "ha" : "yoʻq");
const PARENT_STATUS: Record<string, string> = { PENDING: "kutilmoqda", APPROVED: "tasdiqlangan", REJECTED: "rad etilgan" };
const PAY_STATUS: Record<string, string> = { PENDING: "kutilmoqda", APPROVED: "tasdiqlangan", REJECTED: "rad etilgan" };
const ACCESS: Record<string, string> = { AUTO: "avtomatik", FREE: "bepul ochiq", CLOSED: "yopiq" };

/** «Guruh» ustuni: guruh nomi, bo'lmasa holati (Online, Guruhsiz, Koʻrib chiqilmagan) */
const placeSelect = {
  groupId: true,
  acceptedAt: true,
  finishedAt: true,
  group: { select: { name: true } },
  user: { select: { telegramId: true, subscriptions: { where: paidSubscription, take: 1, select: { id: true } } } },
} satisfies Prisma.StudentProfileSelect;
const place = (s: Prisma.StudentProfileGetPayload<{ select: typeof placeSelect }>) =>
  placeLabel({ group: s.group, state: stateOf(s, s.user.telegramId, s.user.subscriptions.length > 0) });

/** Oylar tushumi: panel (To'lovlar, Statistika) bilan bir xil hisob */
function incomeSheet(groups: GroupMoney[], app: AppMoney[]): Sheet {
  const months = [...new Set([...groups.flatMap((g) => [g.month, g.receivedOn.slice(0, 7)]), ...app.map((a) => a.month)])].sort().reverse();
  const cells = months.map((m) => {
    const i = monthIncome(m, groups, app);
    const other = i.otherMonths.reduce((t, x) => t + x.amountUzs, 0);
    return [monthLabel(m), i.groupsUzs, i.left.amountUzs, i.onlineUzs, i.essaysUzs, i.totalUzs, other];
  });
  return {
    name: "Oylar tushumi",
    columns: [
      { header: "Oy", width: 16 },
      { header: "Guruhlar, shu oy uchun (soʻm)", width: 18 },
      { header: "Shundan hozir guruhda yoʻq oʻquvchilardan (soʻm)", width: 22 },
      { header: "Online obuna (soʻm)", width: 13 },
      { header: "Esse (soʻm)", width: 13 },
      { header: "Jami (soʻm)", width: 14 },
      { header: "Shu oyda boshqa oylar uchun olingan, jamiga kirmaydi (soʻm)", width: 26 },
    ],
    rows: cells,
  };
}

/** Admin paneldan yuklab olinadigan hamma asosiy ma'lumot: bitta Excel fayl, har bo'lim alohida varaqda */
@Injectable()
export class ExportService {
  constructor(private readonly prisma: PrismaService) {}

  async workbook(actorId: string): Promise<{ file: Buffer; name: string }> {
    const [students, groups, attendance, offline, payments, parents] = await Promise.all([
      this.prisma.studentProfile.findMany({
        where: { user: { role: "STUDENT" } },
        orderBy: [{ group: { name: "asc" } }, { user: { firstName: "asc" } }],
        select: {
          ...placeSelect,
          createdAt: true,
          accessMode: true,
          user: {
            select: {
              ...placeSelect.user.select,
              firstName: true,
              lastName: true,
              phone: true,
              username: true,
              isBlocked: true,
              blockedReason: true,
            },
          },
          parents: { select: { status: true, phone: true, relation: true, parent: { select: { firstName: true, lastName: true } } } },
          contacts: { orderBy: { order: "asc" }, select: { relation: true, name: true, phone: true } },
          _count: { select: { attendance: true } },
        },
      }),
      this.prisma.group.findMany({
        orderBy: { name: "asc" },
        select: { name: true, schedule: true, monthlyFeeUzs: true, isActive: true, createdAt: true, _count: { select: { students: true } } },
      }),
      this.prisma.attendance.findMany({
        orderBy: [{ date: "desc" }, { group: { name: "asc" } }],
        select: {
          date: true,
          status: true,
          grade: true,
          note: true,
          notifiedAt: true,
          group: { select: { name: true } },
          markedBy: { select: { firstName: true, lastName: true } },
          student: { select: { user: { select: { firstName: true, lastName: true } } } },
        },
      }),
      this.prisma.offlinePayment.findMany({
        orderBy: [{ month: "desc" }, { createdAt: "desc" }],
        select: {
          ...groupMoneySelect,
          note: true,
          group: { select: { name: true } },
          markedBy: { select: { firstName: true, lastName: true } },
          student: { select: { group: { select: { isActive: true } }, user: { select: { firstName: true, lastName: true, isBlocked: true } } } },
        },
      }),
      this.prisma.payment.findMany({
        orderBy: { createdAt: "desc" },
        select: {
          ...appMoneySelect,
          method: true,
          status: true,
          payerNote: true,
          reviewNote: true,
          plan: { select: { name: true } },
          essayId: true,
          user: { select: { firstName: true, lastName: true, phone: true } },
          reviewedBy: { select: { firstName: true, lastName: true } },
        },
      }),
      this.prisma.parentLink.findMany({
        orderBy: { createdAt: "desc" },
        select: {
          status: true,
          phone: true,
          relation: true,
          rejectReason: true,
          createdAt: true,
          reviewedAt: true,
          parent: { select: { firstName: true, lastName: true, username: true } },
          reviewedBy: { select: { firstName: true, lastName: true } },
          student: { select: { ...placeSelect, user: { select: { ...placeSelect.user.select, firstName: true, lastName: true } } } },
        },
      }),
    ]);

    const sheets: Sheet[] = [
      {
        name: "Oʻquvchilar",
        columns: [
          { header: "Ism-familiya", width: 30 },
          { header: "Guruh", width: 14 },
          { header: "Telefon", width: 16 },
          { header: "Telegram", width: 20 },
          { header: "Botga ulangan", width: 13 },
          { header: "Tasdiqlangan", width: 13 },
          { header: "Ota-ona", width: 40 },
          { header: "Ota-ona raqamlari (qoʻlda)", width: 40 },
          { header: "Davomat yozuvlari", width: 10 },
          { header: "Ilovaga kirish", width: 13 },
          { header: "Bloklangan", width: 24 },
          { header: "Qoʻshilgan", width: 17 },
        ],
        rows: students.map((s) => [
          fullName(s.user),
          place(s),
          s.user.phone,
          s.user.username ? `@${s.user.username}` : "",
          yesNo(s.user.telegramId !== null),
          yesNo(!!s.acceptedAt),
          s.parents
            .map((p) => `${fullName(p.parent)}${p.relation ? ` (${p.relation})` : ""}${p.phone ? ` ${p.phone}` : ""} — ${PARENT_STATUS[p.status]}`)
            .join("; "),
          s.contacts.map((c) => `${[c.relation, c.name].filter(Boolean).join(" ")}: ${c.phone}`).join("; "),
          s._count.attendance,
          ACCESS[s.accessMode] ?? s.accessMode,
          s.user.isBlocked ? `ha${s.user.blockedReason ? `: ${s.user.blockedReason}` : ""}` : "",
          dt(s.createdAt),
        ]),
      },
      {
        name: "Davomat",
        columns: [
          { header: "Sana", width: 12 },
          { header: "Guruh", width: 14 },
          { header: "Oʻquvchi", width: 30 },
          { header: "Holat", width: 11 },
          { header: "Baho", width: 8 },
          { header: "Izoh", width: 30 },
          { header: "Belgilagan", width: 22 },
          { header: "Ota-onaga yuborilgan", width: 17 },
        ],
        rows: attendance.map((a) => [
          day(a.date),
          a.group.name,
          fullName(a.student.user),
          ATTENDANCE_LABELS[a.status as keyof typeof ATTENDANCE_LABELS] ?? a.status,
          a.grade,
          a.note,
          fullName(a.markedBy),
          dt(a.notifiedAt),
        ]),
      },
      {
        name: "Naqd toʻlovlar",
        columns: [
          { header: "Qaysi oy uchun", width: 16 },
          { header: "Davr", width: 16 },
          { header: "Toʻlov sanasi", width: 13 },
          { header: "Kechikish (kun)", width: 11 },
          { header: "Oʻquvchi", width: 30 },
          { header: "Guruh", width: 14 },
          { header: "Summa (soʻm)", width: 13 },
          { header: "Izoh", width: 30 },
          { header: "Belgilagan", width: 22 },
          { header: "Belgilangan vaqt", width: 17 },
        ],
        rows: offline.map((o) => {
          const e = effective(o);
          return [
            monthLabel(o.month),
            periodLabel(e.start, e.end),
            e.paidOn,
            Math.max(0, daysBetween(e.start, e.paidOn)),
            fullName(o.student.user),
            o.group?.name,
            o.amountUzs,
            o.note,
            fullName(o.markedBy),
            dt(o.createdAt),
          ];
        }),
      },
      incomeSheet(offline.map(groupMoney), payments.filter((p) => p.status === "APPROVED").map(appMoney)),
      {
        name: "Ilovadagi toʻlovlar",
        columns: [
          { header: "Vaqt", width: 17 },
          { header: "Kim", width: 30 },
          { header: "Telefon", width: 16 },
          { header: "Nima uchun", width: 22 },
          { header: "Usul", width: 9 },
          { header: "Summa (soʻm)", width: 13 },
          { header: "Holat", width: 13 },
          { header: "Toʻlovchi izohi", width: 30 },
          { header: "Koʻrib chiqdi", width: 22 },
          { header: "Izoh", width: 30 },
        ],
        rows: payments.map((p) => [
          dt(p.createdAt),
          fullName(p.user),
          p.user.phone,
          p.plan?.name ?? (p.essayId ? "esse tekshiruvi" : ""),
          p.method === "MANUAL" ? "karta" : p.method.toLowerCase(),
          p.amountUzs,
          PAY_STATUS[p.status] ?? p.status,
          p.payerNote,
          fullName(p.reviewedBy),
          p.reviewNote,
        ]),
      },
      {
        name: "Ota-onalar",
        columns: [
          { header: "Ota-ona", width: 28 },
          { header: "Kim", width: 10 },
          { header: "Telefon", width: 16 },
          { header: "Telegram", width: 18 },
          { header: "Oʻquvchi", width: 30 },
          { header: "Guruh", width: 14 },
          { header: "Holat", width: 13 },
          { header: "Rad sababi", width: 26 },
          { header: "Koʻrib chiqdi", width: 22 },
          { header: "Soʻrov vaqti", width: 17 },
        ],
        rows: parents.map((l) => [
          fullName(l.parent),
          l.relation,
          l.phone,
          l.parent.username ? `@${l.parent.username}` : "",
          fullName(l.student.user),
          place(l.student),
          PARENT_STATUS[l.status],
          l.rejectReason,
          fullName(l.reviewedBy),
          dt(l.createdAt),
        ]),
      },
      {
        name: "Guruhlar",
        columns: [
          { header: "Guruh", width: 16 },
          { header: "Jadval", width: 22 },
          { header: "Oylik narx (soʻm)", width: 16 },
          { header: "Oʻquvchilar", width: 12 },
          { header: "Faol", width: 7 },
          { header: "Yaratilgan", width: 17 },
        ],
        rows: groups.map((g) => [g.name, g.schedule, g.monthlyFeeUzs, g._count.students, yesNo(g.isActive), dt(g.createdAt)]),
      },
    ];

    await this.prisma.auditLog.create({
      data: { actorId, action: "data.export", entity: "Export", entityId: "xlsx", meta: { students: students.length, attendance: attendance.length } },
    });
    const stamp = dt(new Date()).replace(" ", "_").replace(":", "-");
    return { file: buildXlsx(sheets), name: `onatili_${stamp}.xlsx` };
  }
}
