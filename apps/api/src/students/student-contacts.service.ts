import { BadRequestException, Injectable } from "@nestjs/common";
import {
  type ContactsBulkInput,
  type ContactsBulkResult,
  type ContactsPreview,
  type ContactsPreviewInput,
  linesToRows,
  MAX_CONTACTS,
  NAME_MATCH_THRESHOLD,
  nameTokens,
  normUzPhone,
  parsePhoneRows,
  phoneKey,
  tokensMatchScore,
} from "@onatili/shared";
import { fullName } from "../common/full-name";
import { importTable } from "../external/import-table";
import { PrismaService } from "../prisma/prisma.service";

const MAX_ROWS = 1000;
/** Shu bahodan yuqori yagona nomzod — aniq mos. Aks holda ustoz o'zi tanlaydi */
const SURE = 0.95;

/** Ota-ona raqamlarini ro'yxat bilan kiritish: avval kimga mos kelgani ko'rsatiladi, ustoz tasdiqlagach saqlanadi */
@Injectable()
export class StudentContactsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Saqlamaydi. Bir xil ismli o'quvchilar bo'lsa yoki yozilishi farqli bo'lsa — sure: false */
  async preview(d: ContactsPreviewInput): Promise<ContactsPreview> {
    const { rows, unread } = parsePhoneRows(d.file ? importTable(d.file) : linesToRows(d.text ?? ""));
    if (rows.length > MAX_ROWS) throw new BadRequestException(`Bir martada ko'pi bilan ${MAX_ROWS} ta qator`);
    const students = (
      await this.prisma.studentProfile.findMany({
        where: { user: { role: "STUDENT" }, ...(d.groupId ? { groupId: d.groupId } : {}) },
        select: {
          id: true,
          group: { select: { name: true } },
          user: { select: { firstName: true, lastName: true, phone: true } },
          contacts: { select: { phone: true } },
        },
      })
    ).map((s) => ({
      ...s,
      name: fullName(s.user),
      tokens: nameTokens(fullName(s.user)),
      known: new Set([s.user.phone, ...s.contacts.map((c) => c.phone)].filter(Boolean).map(phoneKey)),
    }));
    const out: ContactsPreview["rows"] = [];
    for (const [i, r] of rows.entries()) {
      // Katta ro'yxat boshqa so'rovlarni kutdirib qo'ymasin
      if (i % 25 === 24) await new Promise((next) => setImmediate(next));
      const tokens = nameTokens(r.name);
      const best = students
        .map((s) => ({ s, score: tokensMatchScore(tokens, s.tokens) }))
        .filter((m) => m.score >= NAME_MATCH_THRESHOLD)
        .sort((a, b) => b.score - a.score)
        .slice(0, 6);
      out.push({
        ...r,
        sure: (best[0]?.score ?? 0) >= SURE && (best[1]?.score ?? 0) < SURE,
        candidates: best.map(({ s }) => ({
          studentId: s.id,
          name: s.name,
          groupName: s.group?.name ?? null,
          phone: s.user.phone,
          fresh: r.phones.filter((p) => !s.known.has(phoneKey(p.phone))).length,
        })),
      });
    }
    return { rows: out, unread };
  }

  /** Borlari yoniga qo'shadi: takror raqam, o'quvchining o'z raqami va 5 tadan ortig'i o'tkazib yuboriladi */
  async add(actorId: string, d: ContactsBulkInput): Promise<ContactsBulkResult> {
    const students = new Map(
      (
        await this.prisma.studentProfile.findMany({
          where: { id: { in: d.items.map((i) => i.studentId) }, user: { role: "STUDENT" } },
          select: { id: true, user: { select: { phone: true } }, contacts: { select: { phone: true } } },
        })
      ).map((s) => [s.id, { count: s.contacts.length, known: new Set([s.user.phone, ...s.contacts.map((c) => c.phone)].filter(Boolean).map(phoneKey)) }]),
    );
    const data: { studentId: string; relation: string; name: string | null; phone: string; order: number }[] = [];
    let skipped = 0;
    for (const { studentId, contacts } of d.items)
      for (const c of contacts) {
        const s = students.get(studentId);
        const key = phoneKey(c.phone);
        if (!s || s.known.has(key) || s.count >= MAX_CONTACTS) {
          skipped++;
          continue;
        }
        s.known.add(key);
        data.push({ studentId, relation: c.relation, name: c.name, phone: normUzPhone(c.phone) ?? c.phone, order: s.count++ });
      }
    const result = { students: new Set(data.map((x) => x.studentId)).size, added: data.length, skipped };
    await this.prisma.$transaction([
      this.prisma.studentContact.createMany({ data }),
      this.prisma.auditLog.create({ data: { actorId, action: "student.contacts", entity: "StudentProfile", entityId: "bulk", meta: result } }),
    ]);
    return result;
  }
}
