import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma, PrismaClient } from "@onatili/db";
import { closeRestoredReceipts, restorePart } from "../billing/offline-part-trash";
import { PrismaService } from "../prisma/prisma.service";
import { filesOf, trashAudit } from "./trash-purge";
import { dropLostLinks, dropTwins, insertRows, q, relinkInTrash, reopenChecking, repointTrash, type Fk, type Row, type SetNull } from "./trash-restore";

/**
 * Muddat YOʻQ: oʻchirilgan narsa butunlay oʻchmaydi, istalgan payt tiklanadi (Sanjar qarori, 2026-12-26).
 * `purgeAt` ustuni eski sxemadan qolgan va majburiy: hech kim oʻqimaydi, uzoq sana yoziladi.
 */
const NEVER = new Date("9999-12-31T00:00:00Z");
export type TrashKind =
  | "STUDENT"
  | "LESSON"
  | "QUESTION"
  | "TEST"
  | "TOPIC"
  | "COURSE"
  | "GROUP"
  | "PASSAGE"
  | "EXTERNAL_TEST"
  | "OFFLINE_PAYMENT"
  | "OFFLINE_PART"
  | "PAYMENT"
  | "PARENT_LINK"
  | "GOLD_ESSAY"
  | "ESSAY"
  | "ESSAY_BATCH"
  | "EXPENSE"
  | "ANNOUNCEMENT";
/** Prisma modeli -> jadval nomi (Prisma jadvallarni model nomi bilan yaratadi) */
const TABLE: Record<TrashKind, string> = {
  STUDENT: "User",
  LESSON: "Lesson",
  QUESTION: "Question",
  TEST: "Test",
  TOPIC: "Topic",
  COURSE: "Course",
  GROUP: "Group",
  PASSAGE: "Passage",
  EXTERNAL_TEST: "ExternalTest",
  OFFLINE_PAYMENT: "OfflinePayment",
  OFFLINE_PART: "OfflinePaymentPart",
  PAYMENT: "Payment",
  PARENT_LINK: "ParentLink",
  GOLD_ESSAY: "GoldEssay",
  ESSAY: "Essay",
  ESSAY_BATCH: "EssayBatch",
  EXPENSE: "Expense",
  ANNOUNCEMENT: "Announcement",
};

/** Tiklashda xuddi shunday yozuv allaqachon bo'lsa (unique): nima qilish kerakligini aytadi */
const CONFLICT: Partial<Record<string, string>> = {
  STUDENT: "Tiklab boʻlmadi: bu oʻquvchi botga qayta kirib, yangi hisob ochgan. Avval yangi hisobni oʻchiring, keyin tiklang.",
  EXTERNAL_TEST: "Tiklab boʻlmadi: shu test fayli qayta import qilingan. Avval yangi import qilinganini oʻchiring, keyin tiklang.",
  OFFLINE_PAYMENT: "Tiklab boʻlmadi: shu oy uchun toʻlov qayta belgilangan. Kerak boʻlsa, avval yangisini olib tashlang.",
  OFFLINE_PART: "Tiklab boʻlmadi: shu chekdagi pul qayta yozilgan.",
  PAYMENT: "Tiklab boʻlmadi: shu esse uchun yangi chek yuborilgan.",
  PARENT_LINK: "Tiklab boʻlmadi: bu ota-ona qayta ulangan (yoki soʻrov yuborgan).",
  GOLD_ESSAY: "Tiklab boʻlmadi: shu esse sinov toʻplamiga qayta qoʻshilgan.",
  ESSAY: "Tiklab boʻlmadi: shu guruh essesida bu oʻquvchiga yangi esse kiritilgan. Avval yangisini oʻchiring, keyin tiklang.",
};

type Tx = Prisma.TransactionClient | PrismaClient;
interface Removal {
  kind: TrashKind;
  id: string;
  title: string;
  actorId: string | null;
  videoIds?: string[];
}
interface Snapshot {
  payload: Record<string, Row[]>;
  setNull: SetNull[];
  rows: number;
}

/**
 * Korzinka. O'chirishdan oldin yozuv va Postgres'dagi ON DELETE CASCADE bo'yicha u bilan birga o'chadigan
 * barcha qatorlar (o'quvchi: urinishlar, javoblar, esselar, to'lovlar, davomat...) JSON sifatida saqlanadi.
 * Tiklashda jadvallar bog'liqlik tartibida (avval ota, keyin bola) aynan o'sha id'lar bilan qaytariladi.
 * Bog'liqliklar bazaning o'zidan o'qiladi: sxemaga yangi jadval qo'shilsa ham qo'lda yozish shart emas.
 */
@Injectable()
export class TrashService {
  private meta: Promise<{ fks: Fk[]; pks: Map<string, string[]>; columns: Map<string, Set<string>> }> | null = null;

  constructor(private readonly prisma: PrismaService) {}

  /** Yozuvni korzinkaga olib, o'chiradi (bitta tranzaksiyada) */
  async remove(opts: Removal) {
    return this.prisma.$transaction((tx) => this.removeIn(tx, opts), { timeout: 60_000 });
  }

  /** Xuddi shu, chaqiruvchining tranzaksiyasi ichida (hisoblar birlashtirilganda) */
  async removeIn(tx: Prisma.TransactionClient, opts: Removal) {
    const table = TABLE[opts.kind];
    const actor = opts.actorId ? await tx.user.findUnique({ where: { id: opts.actorId }, select: { firstName: true, lastName: true } }) : null;
    const actorName = actor ? [actor.firstName, actor.lastName].filter(Boolean).join(" ") : null;
    const snap = await this.capture(tx, table, opts.id);
    if (!snap.rows) throw new NotFoundException("Topilmadi");
    await tx.$executeRawUnsafe(`DELETE FROM ${q(table)} WHERE "id" = $1`, opts.id);
    const item = await tx.trashItem.create({
      data: {
        kind: opts.kind,
        entityId: opts.id,
        title: opts.title,
        payload: snap.payload as Prisma.InputJsonValue,
        setNull: snap.setNull as Prisma.InputJsonValue,
        files: filesOf(snap.payload),
        videoIds: opts.videoIds ?? [],
        rows: snap.rows,
        deletedById: opts.actorId,
        deletedBy: actorName,
        purgeAt: NEVER,
      },
    });
    return { trashId: item.id, rows: snap.rows };
  }

  async list() {
    const items = await this.prisma.trashItem.findMany({
      orderBy: { createdAt: "desc" },
      select: { id: true, kind: true, title: true, rows: true, deletedBy: true, createdAt: true },
    });
    return items.map((i) => ({ ...i, createdAt: i.createdAt.toISOString() }));
  }

  /** Aynan joyiga tiklaydi. To'qnashuv bo'lsa (masalan, o'quvchi botga qayta kirib yangi hisob ochgan) — tushunarli xato */
  async restore(id: string, actorId: string | null = null) {
    const item = await this.prisma.trashItem.findUnique({ where: { id } });
    if (!item) throw new NotFoundException("Korzinkada topilmadi");
    const payload = item.payload as Record<string, Row[]>;
    const setNull = item.setNull as Snapshot["setNull"];
    const { fks, pks, columns } = await this.loadMeta();
    const order = topoOrder(Object.keys(payload), fks);
    const dropped: Record<string, Row[]> = {};
    try {
      await this.prisma.$transaction(
        async (tx) => {
          // Bitta pul (bo'lak): qatorni qaytarishning o'zi yetmaydi, oyning jami summasi ham tiklanadi
          if (item.kind === "OFFLINE_PART") {
            await restorePart(tx, payload);
            await tx.trashItem.delete({ where: { id } });
            return;
          }
          for (const t of order) {
            if (!payload[t]?.length) continue;
            const { rows, twins } = dropTwins(t, payload[t]);
            if (twins.length) dropped[t] = twins;
            await insertRows(tx, t, await dropLostLinks(tx, t, rows, payload, fks), columns.get(t) ?? new Set());
          }
          for (const s of setNull) {
            const cols = pks.get(s.table) ?? ["id"];
            const where = cols.map((c, i) => `${q(c)}::text = $${i + 2}`).join(" AND ");
            const found = await tx.$executeRawUnsafe(
              `UPDATE ${q(s.table)} SET ${q(s.col)} = $1 WHERE ${where} AND ${q(s.col)} IS NULL`,
              s.value,
              ...cols.map((c) => String(s.pk[c])),
            );
            if (!found) await relinkInTrash(tx, s);
          }
          await reopenChecking(tx, payload);
          if (item.kind === "OFFLINE_PAYMENT") await closeRestoredReceipts(tx, payload);
          await tx.trashItem.delete({ where: { id } });
        },
        { timeout: 60_000 },
      );
    } catch (e) {
      const code = (e as { code?: string; meta?: { code?: string } }).meta?.code ?? (e as { code?: string }).code;
      const msg = String((e as Error).message ?? "");
      if (code === "23505" || /23505|unique/i.test(msg))
        throw new ConflictException(CONFLICT[item.kind] ?? "Tiklab boʻlmadi: xuddi shunday yozuv allaqachon mavjud.");
      if (code === "23503" || /23503|foreign key/i.test(msg))
        throw new ConflictException("Tiklab boʻlmadi: unga bogʻliq maʼlumot (masalan, test, guruh yoki mavzu) oʻchib ketgan. Avval oʻshani tiklang.");
      throw e;
    }
    await trashAudit(this.prisma, actorId, "trash.restore", item, dropped);
    return { ok: true, kind: item.kind, entityId: item.entityId };
  }

  /** Hisoblar birlashtirildi: korzinkadagi yozuvlar yo'q bo'lgan hisob o'rniga qolganiga qaraydi */
  async repoint(tx: Prisma.TransactionClient, ids: [from: string, to: string][]) {
    for (const [from, to] of ids) await repointTrash(tx, from, to);
  }

  // ---------------- ichki ----------------

  private loadMeta() {
    this.meta ??= (async () => {
      const fks = await this.prisma.$queryRawUnsafe<Fk[]>(`
        SELECT cl.relname AS child, att.attname AS "childCol", pcl.relname AS parent, patt.attname AS "parentCol", con.confdeltype::text AS "onDelete"
        FROM pg_constraint con
        JOIN pg_class cl ON cl.oid = con.conrelid
        JOIN pg_class pcl ON pcl.oid = con.confrelid
        JOIN pg_attribute att ON att.attrelid = con.conrelid AND att.attnum = con.conkey[1]
        JOIN pg_attribute patt ON patt.attrelid = con.confrelid AND patt.attnum = con.confkey[1]
        WHERE con.contype = 'f' AND array_length(con.conkey, 1) = 1 AND cl.relnamespace = 'public'::regnamespace`);
      const pkRows = await this.prisma.$queryRawUnsafe<{ table: string; col: string }[]>(`
        SELECT cl.relname AS "table", a.attname AS col
        FROM pg_index i JOIN pg_class cl ON cl.oid = i.indrelid
        JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY(i.indkey)
        WHERE i.indisprimary AND cl.relnamespace = 'public'::regnamespace
        ORDER BY cl.relname, array_position(i.indkey, a.attnum)`);
      const pks = new Map<string, string[]>();
      for (const r of pkRows) pks.set(r.table, [...(pks.get(r.table) ?? []), r.col]);
      const colRows = await this.prisma.$queryRawUnsafe<{ table: string; cols: string[] }[]>(`
        SELECT table_name AS "table", array_agg(column_name::text) AS cols
        FROM information_schema.columns WHERE table_schema = 'public' AND is_generated = 'NEVER' GROUP BY table_name`);
      return { fks, pks, columns: new Map(colRows.map((r) => [r.table, new Set(r.cols)])) };
    })();
    return this.meta;
  }

  /** Ildiz qator va kaskad bo'yicha o'chadigan barcha qatorlar */
  private async capture(tx: Tx, rootTable: string, rootId: string): Promise<Snapshot> {
    const { fks, pks } = await this.loadMeta();
    const payload: Record<string, Row[]> = {};
    const seen = new Map<string, Set<string>>();
    const key = (t: string, r: Row) => (pks.get(t) ?? ["id"]).map((c) => String(r[c])).join("|");
    const add = (t: string, rows: Row[]) => {
      const s = seen.get(t) ?? new Set<string>();
      seen.set(t, s);
      const fresh = rows.filter((r) => !s.has(key(t, r)));
      fresh.forEach((r) => s.add(key(t, r)));
      if (fresh.length) payload[t] = [...(payload[t] ?? []), ...fresh];
      return fresh;
    };
    const select = (t: string, col: string, values: string[]) =>
      tx
        .$queryRawUnsafe<{ r: Row }[]>(`SELECT to_jsonb(x) AS r FROM ${q(t)} x WHERE x.${q(col)}::text = ANY($1::text[])`, values)
        .then((rs) => rs.map((x) => x.r));

    const queue: { table: string; rows: Row[] }[] = [{ table: rootTable, rows: add(rootTable, await select(rootTable, "id", [rootId])) }];
    const nulls: Snapshot["setNull"] = [];
    while (queue.length) {
      const { table, rows } = queue.shift()!;
      if (!rows.length) continue;
      for (const fk of fks.filter((f) => f.parent === table)) {
        const values = [
          ...new Set(
            rows
              .map((r) => r[fk.parentCol])
              .filter((v) => v !== null && v !== undefined)
              .map(String),
          ),
        ];
        if (!values.length) continue;
        const children = await select(fk.child, fk.childCol, values);
        if (fk.onDelete === "c") {
          const fresh = add(fk.child, children);
          if (fresh.length) queue.push({ table: fk.child, rows: fresh });
        } else if (fk.onDelete === "n") {
          const cols = pks.get(fk.child) ?? ["id"];
          for (const c of children)
            nulls.push({ table: fk.child, pk: Object.fromEntries(cols.map((k) => [k, c[k]])), col: fk.childCol, value: c[fk.childCol] });
        }
      }
    }
    // Korzinkadagi qatorlarning o'ziga tegishli SET NULL'lar kerak emas (ular to'liq tiklanadi)
    const setNull = nulls.filter((n) => !seen.get(n.table)?.has((pks.get(n.table) ?? ["id"]).map((c) => String(n.pk[c])).join("|")));
    return { payload, setNull, rows: Object.values(payload).reduce((s, r) => s + r.length, 0) };
  }
}

/** Jadvallarni bog'liqlik tartibida: ota jadval bolasidan oldin */
function topoOrder(tables: string[], fks: Fk[]) {
  const set = new Set(tables);
  const deps = new Map(tables.map((t) => [t, new Set(fks.filter((f) => f.child === t && set.has(f.parent) && f.parent !== t).map((f) => f.parent))]));
  const out: string[] = [];
  const visit = (t: string, stack = new Set<string>()) => {
    if (out.includes(t) || stack.has(t)) return;
    stack.add(t);
    deps.get(t)?.forEach((d) => visit(d, stack));
    out.push(t);
  };
  tables.forEach((t) => visit(t));
  return out;
}
