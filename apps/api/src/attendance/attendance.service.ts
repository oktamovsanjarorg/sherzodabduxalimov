import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma } from "@onatili/db";
import {
  type AdminGroup,
  type AdminStudent,
  type AttendanceDay,
  type AttendanceMonth,
  type AttendanceNotifyResult,
  type AttendanceSaveInput,
  type AttendanceStatusName,
  type AbsenceReason,
  type GroupInput,
  GRADE_MAX,
  absenceWord,
  addDays,
  tashkentToday,
} from "@onatili/shared";
import { reasonOf } from "../absence/reason";
import { notFinished } from "../billing/finished";
import { fillStartedOn } from "../billing/offline-state";
import { NotifyService } from "../notify/notify.service";
import { esc } from "../notify/telegram";
import { PrismaService } from "../prisma/prisma.service";
import { userSearchWhere } from "../users/user-search";
import { TrashService } from "../trash/trash.service";
import { attendanceRow } from "./save-item";

const studentInclude = {
  user: { select: { id: true, firstName: true, lastName: true, username: true, phone: true, telegramId: true } },
  group: { select: { id: true, name: true } },
  parents: {
    where: { status: { in: ["PENDING", "APPROVED"] } },
    include: { parent: { select: { firstName: true, lastName: true, username: true, telegramId: true } } },
  },
} satisfies Prisma.StudentProfileInclude;
type StudentRow = Prisma.StudentProfileGetPayload<{ include: typeof studentInclude }>;

const fullName = (u: { firstName: string; lastName: string | null }) => [u.firstName, u.lastName].filter(Boolean).join(" ");
const toDate = (d: string) => new Date(`${d}T00:00:00.000Z`);
const fmtDate = (d: string) => d.split("-").reverse().join(".");

const EMOJI: Record<AttendanceStatusName, string> = { PRESENT: "✅", LATE: "⏰", ABSENT: "❌", EXCUSED: "📝" };

/** Ota-onaga boradigan matn. «Kelmadi» bu yerdan ketmaydi: u «Nega kelmadi?» savoli bilan boradi (absence/ask-runner.ts) */
export function attendanceMessage(
  child: string,
  group: string,
  date: string,
  status: AttendanceStatusName,
  note?: string | null,
  correction = false,
  grade?: number | null,
  reason?: AbsenceReason | null,
) {
  const phrase: Record<AttendanceStatusName, string> = {
    PRESENT: "darsga keldi",
    LATE: "darsga kechikib keldi",
    ABSENT: "darsga kelmadi",
    EXCUSED: "sababli darsda qatnashmadi",
  };
  return [
    correction ? "✏️ <b>Tuzatish</b>" : null,
    `${EMOJI[status]} <b>${esc(child)}</b> ${fmtDate(date)} kuni ${phrase[status]}.`,
    `Guruh: ${esc(group)}`,
    grade ? `Baho: <b>${grade}/${GRADE_MAX}</b>` : null,
    reason ? `Sababi: ${esc(absenceWord(reason))}${reason.by === "STUDENT" ? " (oʻquvchi oldindan aytgan)" : " (oldindan aytilgan)"}` : null,
    note ? `Izoh: ${esc(note)}` : null,
  ]
    .filter(Boolean)
    .join("\n");
}

@Injectable()
export class AttendanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notify: NotifyService,
    private readonly trash: TrashService,
  ) {}

  private toStudent(s: StudentRow): AdminStudent {
    return {
      userId: s.user.id,
      studentId: s.id,
      name: fullName(s.user),
      username: s.user.username,
      phone: s.user.phone,
      groupId: s.group?.id ?? null,
      groupName: s.group?.name ?? null,
      parents: s.parents.map((p) => ({
        linkId: p.id,
        status: p.status,
        name: fullName(p.parent),
        username: p.parent.username,
        phone: p.phone,
        relation: p.relation,
      })),
    };
  }

  // ---------------- Guruhlar ----------------

  async listGroups(): Promise<AdminGroup[]> {
    const gs = await this.prisma.group.findMany({ orderBy: [{ isActive: "desc" }, { name: "asc" }], include: { _count: { select: { students: true } } } });
    return gs.map((g) => ({ id: g.id, name: g.name, schedule: g.schedule, isActive: g.isActive, studentCount: g._count.students }));
  }

  async createGroup(actorId: string, d: GroupInput) {
    const g = await this.prisma.group.create({ data: { name: d.name, schedule: d.schedule ?? null, isActive: d.isActive ?? true } });
    await this.prisma.auditLog.create({ data: { actorId, action: "create", entity: "Group", entityId: g.id } });
    return g;
  }

  async updateGroup(actorId: string, id: string, d: Partial<GroupInput>) {
    await this.mustGroup(id);
    const g = await this.prisma.group.update({ where: { id }, data: d });
    await this.prisma.auditLog.create({ data: { actorId, action: "update", entity: "Group", entityId: id, meta: d } });
    return g;
  }

  async deleteGroup(actorId: string, id: string) {
    const g = await this.prisma.group.findUnique({ where: { id }, include: { _count: { select: { attendance: true, students: true } } } });
    if (!g) throw new NotFoundException("Guruh topilmadi");
    if (g._count.attendance > 0) throw new ConflictException("Guruhda davomat tarixi bor. Oʻchirish oʻrniga «Faolsizlantirish»ni bosing.");
    if (g._count.students > 0) throw new ConflictException("Avval guruhdagi oʻquvchilarni chiqaring");
    await this.trash.remove({ kind: "GROUP", id, title: g.name, actorId });
    await this.prisma.auditLog.create({ data: { actorId, action: "delete", entity: "Group", entityId: id, meta: { name: g.name } } });
    return { ok: true };
  }

  async groupStudents(groupId: string): Promise<AdminStudent[]> {
    await this.mustGroup(groupId);
    const rows = await this.prisma.studentProfile.findMany({
      where: { groupId },
      include: studentInclude,
      orderBy: { user: { firstName: "asc" } },
    });
    return rows.map((r) => this.toStudent(r));
  }

  /** O'quvchilarni qidirish (guruhga qo'shish uchun) */
  async searchStudents(q: string): Promise<AdminStudent[]> {
    const search = userSearchWhere(q);
    const rows = await this.prisma.studentProfile.findMany({
      where: {
        user: {
          role: "STUDENT",
          ...(search ?? {}),
        },
      },
      include: studentInclude,
      orderBy: { createdAt: "desc" },
      take: 30,
    });
    return rows.map((r) => this.toStudent(r));
  }

  async addStudents(actorId: string, groupId: string, studentIds: string[]) {
    await this.mustGroup(groupId);
    const { count } = await this.prisma.studentProfile.updateMany({
      where: { id: { in: studentIds } },
      data: { groupId, mode: "OFFLINE", acceptedAt: new Date(), ...notFinished },
    });
    await fillStartedOn(this.prisma, studentIds);
    await this.prisma.auditLog.create({ data: { actorId, action: "group.add", entity: "Group", entityId: groupId, meta: { studentIds } } });
    return { added: count };
  }

  async removeStudent(actorId: string, groupId: string, studentId: string) {
    const { count } = await this.prisma.studentProfile.updateMany({ where: { id: studentId, groupId }, data: { groupId: null, mode: "ONLINE" } });
    if (!count) throw new NotFoundException("Oʻquvchi bu guruhda emas");
    await this.prisma.auditLog.create({ data: { actorId, action: "group.remove", entity: "Group", entityId: groupId, meta: { studentId } } });
    return { ok: true };
  }

  // ---------------- Davomat ----------------

  async day(groupId: string, date: string): Promise<AttendanceDay> {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new BadRequestException("Sana notoʻgʻri");
    const g = await this.mustGroup(groupId);
    const students = await this.groupStudents(groupId);
    const [marks, notices] = await Promise.all([
      // Shu kuni boshqa guruhda belgilangan (keyin guruhi almashgan) ham ko'rinadi: aks holda «belgilanmagan» bo'lib, ustidan «keldi» yozilardi
      this.prisma.attendance.findMany({ where: { date: toDate(date), studentId: { in: students.map((s) => s.studentId) } } }),
      this.prisma.absenceNotice.findMany({ where: { date: toDate(date), studentId: { in: students.map((s) => s.studentId) } } }),
    ]);
    const byStudent = new Map(marks.map((m) => [m.studentId, m]));
    const ahead = new Map(notices.map((n) => [n.studentId, { kind: n.kind, text: n.text, by: n.by }]));
    return {
      date,
      group: { id: g.id, name: g.name, schedule: g.schedule, isActive: g.isActive, studentCount: students.length },
      rows: students.map((s) => {
        const m = byStudent.get(s.studentId);
        return {
          student: s,
          status: m?.status ?? null,
          grade: m?.grade ?? null,
          note: m?.note ?? null,
          reason: m ? reasonOf(m) : (ahead.get(s.studentId) ?? null),
          notifiedAt: m?.notifiedAt?.toISOString() ?? null,
        };
      }),
    };
  }

  /**
   * Davomat va baholarni saqlaydi. Ota-onaga xabar BU YERDA yuborilmaydi: ustoz hammasini tekshirib,
   * keyin `notifyParents` bilan yuboradi. O'zgargan yozuvning "yuborilgan" belgisi olinadi (qayta yuborish mumkin).
   * «Kelmadi» esa shu yerda rejalashtiriladi (save-item.ts).
   */
  async save(actorId: string, groupId: string, d: AttendanceSaveInput) {
    await this.mustGroup(groupId);
    const date = toDate(d.date);
    const today = tashkentToday();
    if (d.date > today) throw new BadRequestException("Kelajakdagi sana uchun davomat olib boʻlmaydi");

    const students = await this.prisma.studentProfile.findMany({ where: { id: { in: d.items.map((i) => i.studentId) } }, select: { id: true, groupId: true } });
    const byId = new Map(students.map((s) => [s.id, s]));
    if (d.items.some((i) => byId.get(i.studentId)?.groupId !== groupId)) throw new BadRequestException("Baʼzi oʻquvchilar bu guruhda emas");

    const mine = { date, studentId: { in: d.items.map((i) => i.studentId) } };
    const [marks, notices] = await Promise.all([this.prisma.attendance.findMany({ where: mine }), this.prisma.absenceNotice.findMany({ where: mine })]);
    const prev = new Map(marks.map((a) => [a.studentId, a]));
    const ahead = new Map(notices.map((n) => [n.studentId, n]));

    const day = d.date === today ? "today" : d.date === addDays(today, -1) ? "yesterday" : "older";
    let changedCount = 0;
    for (const { studentId, ...item } of d.items) {
      const row = attendanceRow({ studentId, ...item }, prev.get(studentId), ahead.get(studentId), day);
      if (!row) continue;
      changedCount++;
      await this.prisma.attendance.upsert({
        where: { studentId_date: { studentId, date } },
        update: { ...row, groupId, markedById: actorId },
        create: { ...row, studentId, groupId, date, markedById: actorId },
      });
    }
    await this.prisma.auditLog.create({
      data: { actorId, action: "attendance.save", entity: "Group", entityId: groupId, meta: { date: d.date, count: d.items.length, changed: changedCount } },
    });
    return { saved: d.items.length, changed: changedCount };
  }

  /**
   * Shu kun, shu guruhning hali yuborilmagan yozuvlarini tasdiqlangan ota-onalarga yuboradi. «Kelmadi» bunga kirmaydi: uni worker
   * so'raydi (asking — nechtasi). Savol ketgandan keyin «keldi» deb tuzatilgan bo'lsa, o'quvchining o'ziga ham aytiladi
   */
  async notifyParents(actorId: string, groupId: string, dateStr: string): Promise<AttendanceNotifyResult> {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) throw new BadRequestException("Sana notoʻgʻri");
    const g = await this.mustGroup(groupId);
    const day = { groupId, date: toDate(dateStr) };
    const unsent = { status: { not: "ABSENT" as const }, OR: [{ notifiedAt: null }, { askedAt: { not: null } }] };
    const [pending, asking] = await Promise.all([
      this.prisma.attendance.findMany({ where: { ...day, ...unsent }, include: { student: { include: studentInclude } } }),
      this.prisma.attendance.count({ where: { ...day, status: "ABSENT", askAt: { not: null } } }),
    ]);
    let notified = 0;
    let students = 0;
    let withoutParent = 0;
    for (const rec of pending) {
      const parents = rec.student.parents.filter((p) => p.status === "APPROVED");
      const wasAsked = rec.askedAt !== null;
      if (!parents.length && !wasAsked) {
        withoutParent++;
        continue;
      }
      // Avval belgilaymiz: ikki marta bosilsa, ikkinchi so'rov bu yozuvni qayta yubormaydi
      const claimed = await this.prisma.attendance.updateMany({
        where: { id: rec.id, ...unsent },
        data: { notifiedAt: new Date(), askedAt: null, reaskedAt: null },
      });
      if (!claimed.count) continue;
      const name = fullName(rec.student.user);
      const text = attendanceMessage(name, g.name, dateStr, rec.status, rec.note, rec.corrected || wasAsked, rec.grade, reasonOf(rec));
      for (const p of parents) {
        await this.notify.send(p.parent.telegramId, text, rec.id);
        notified++;
      }
      if (wasAsked) await this.notify.send(rec.student.user.telegramId, text);
      if (parents.length) students++;
      else withoutParent++;
    }
    await this.prisma.auditLog.create({
      data: { actorId, action: "attendance.notify", entity: "Group", entityId: groupId, meta: { date: dateStr, notified, students, asking } },
    });
    return { notified, students, withoutParent, asking };
  }

  async month(groupId: string, month: string): Promise<AttendanceMonth> {
    if (!/^\d{4}-\d{2}$/.test(month)) throw new BadRequestException("Oy notoʻgʻri (YYYY-MM)");
    const [y, m] = month.split("-").map(Number);
    const from = new Date(Date.UTC(y, m - 1, 1));
    const to = new Date(Date.UTC(y, m, 1));
    const [students, marks] = await Promise.all([
      this.groupStudents(groupId),
      this.prisma.attendance.findMany({ where: { groupId, date: { gte: from, lt: to } }, orderBy: { date: "asc" } }),
    ]);
    const days = [...new Set(marks.map((a) => a.date.toISOString().slice(0, 10)))];
    return {
      month,
      days,
      rows: students.map((s) => ({
        student: s,
        marks: Object.fromEntries(marks.filter((a) => a.studentId === s.studentId).map((a) => [a.date.toISOString().slice(0, 10), a.status])),
        grades: Object.fromEntries(
          marks.filter((a) => a.studentId === s.studentId && a.grade !== null).map((a) => [a.date.toISOString().slice(0, 10), a.grade as number]),
        ),
      })),
    };
  }

  private async mustGroup(id: string) {
    const g = await this.prisma.group.findUnique({ where: { id } });
    if (!g) throw new NotFoundException("Guruh topilmadi");
    return g;
  }
}
