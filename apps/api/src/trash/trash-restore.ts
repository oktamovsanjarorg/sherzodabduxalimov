import type { Prisma } from "@onatili/db";

type Tx = Prisma.TransactionClient;
export type Row = Record<string, unknown>;
export interface Fk {
  child: string;
  childCol: string;
  parent: string;
  parentCol: string;
  /** c = CASCADE, n = SET NULL, boshqasi — o'chirishga to'sqinlik qiladi */
  onDelete: string;
}
export type SetNull = { table: string; pk: Row; col: string; value: unknown };

export const q = (id: string) => `"${id.replace(/"/g, '""')}"`;

/**
 * Faqat yozuvda bor ustunlar yoziladi. O'chirilgandan keyin jadvalga yangi ustun qo'shilgan bo'lsa, baza o'zining
 * boshlang'ich qiymatini qo'yadi (aks holda majburiy ustunga NULL tushib, eski yozuv umuman tiklanmaydi).
 */
export async function insertRows(tx: Tx, table: string, rows: Row[], columns: Set<string>) {
  const cols = Object.keys(rows[0] ?? {}).filter((c) => columns.has(c));
  const list = cols.map(q).join(", ");
  await tx.$executeRawUnsafe(
    `INSERT INTO ${q(table)} (${list}) SELECT ${list} FROM jsonb_populate_recordset(NULL::${q(table)}, $1::jsonb)`,
    JSON.stringify(rows),
  );
}

/**
 * Ixtiyoriy bog'lanish (masalan, sinov natijasi → o'quvchi) egasi bazada ham, korzinkada ham qolmagan bo'lsa bo'shatiladi:
 * natija «topilmagan» bo'lib tiklanadi. Egasi korzinkada bo'lsa tegilmaydi: avval o'sha tiklanadi, bog'lanish yo'qolmaydi.
 */
export async function dropLostLinks(tx: Tx, table: string, rows: Row[], payload: Record<string, Row[]>, fks: Fk[]) {
  let out = rows;
  for (const fk of fks.filter((f) => f.child === table && f.onDelete === "n")) {
    const inside = new Set((payload[fk.parent] ?? []).map((r) => String(r[fk.parentCol])));
    const ids = [...new Set(out.flatMap((r) => (r[fk.childCol] == null ? [] : [String(r[fk.childCol])])))].filter((v) => !inside.has(v));
    if (!ids.length) continue;
    const lost = await tx.$queryRawUnsafe<{ id: string }[]>(
      `SELECT v AS id FROM unnest($1::text[]) v
       WHERE NOT EXISTS (SELECT 1 FROM ${q(fk.parent)} p WHERE p.${q(fk.parentCol)}::text = v)
         AND NOT EXISTS (SELECT 1 FROM "TrashItem" t WHERE t.payload->$2::text @> jsonb_build_array(jsonb_build_object($3::text, v)))`,
      ids,
      fk.parent,
      fk.parentCol,
    );
    const gone = new Set(lost.map((x) => x.id));
    if (gone.size) out = out.map((r) => (gone.has(String(r[fk.childCol])) ? { ...r, [fk.childCol]: null } : r));
  }
  return out;
}

/** Bog'langan yozuvning o'zi hozir korzinkada: bog'lanish o'sha yerda tiklanadi, u qaytarilganda joyida bo'ladi */
export async function relinkInTrash(tx: Tx, s: SetNull) {
  const pk = JSON.stringify([s.pk]);
  await tx.$executeRawUnsafe(
    `UPDATE "TrashItem" t SET payload = jsonb_set(t.payload, ARRAY[$1::text], (
       SELECT jsonb_agg(CASE WHEN r @> ($2::jsonb->0) AND r->$3::text = 'null'::jsonb THEN r || jsonb_build_object($3::text, $4::jsonb) ELSE r END ORDER BY n)
       FROM jsonb_array_elements(t.payload->$1::text) WITH ORDINALITY x(r, n)))
     WHERE t.payload->$1::text @> $2::jsonb`,
    s.table,
    pk,
    s.col,
    JSON.stringify(s.value),
  );
}

/** AI tekshirayotganda o'chirilgan esse: navbatdagi ishi o'tkazib yuborilgan. «Tekshirilmoqda» bo'lib qotmasin, qayta yuborsa bo'ladi */
export async function reopenChecking(tx: Tx, payload: Record<string, Row[]>) {
  const ids = (t: string, status: string) => (payload[t] ?? []).flatMap((r) => (r.status === status ? [String(r.id)] : []));
  const essays = ids("Essay", "AI_CHECKING");
  if (essays.length) await tx.essay.updateMany({ where: { id: { in: essays } }, data: { status: "AI_FAILED" } });
  const paper = ids("ExternalEssay", "CHECKING");
  if (paper.length)
    await tx.externalEssay.updateMany({ where: { id: { in: paper } }, data: { status: "FAILED", error: "AI tekshira olmadi. Qayta urinib koʻring." } });
}

/** Yo'q bo'lgan hisob id'si korzinkadagi hamma yozuvda qolgan hisobnikiga almashadi (id'lar takrorlanmas satr) */
export async function repointTrash(tx: Tx, from: string, to: string) {
  await tx.$executeRaw`
    UPDATE "TrashItem" SET payload = replace(payload::text, ${from}, ${to})::jsonb, "setNull" = replace("setNull"::text, ${from}, ${to})::jsonb
    WHERE strpos(payload::text, ${from}) > 0 OR strpos("setNull"::text, ${from}) > 0`;
}

/** Bitta o'quvchida bittadan bo'ladigan qatorlar (bazadagi unique) */
const ONE_EACH: Record<string, string[]> = {
  LessonProgress: ["userId", "lessonId"],
  AnnouncementRecipient: ["announcementId", "userId"],
  Attendance: ["studentId", "date"],
  Essay: ["batchId", "userId"],
};

/**
 * Korzinkada turganda ikki hisob birlashgan bo'lsa (repointTrash), bitta o'quvchida ikkita bir xil qator qoladi va butun yozuv
 * tiklanmay qolardi. Birlashtirishdagi qoida: bittasi qoladi (tugatilgan dars ustun), ikkinchi esse esa guruhsiz esse bo'lib tiklanadi.
 */
export function dropTwins(table: string, rows: Row[]): { rows: Row[]; twins: Row[] } {
  const cols = ONE_EACH[table];
  if (!cols) return { rows, twins: [] };
  const seen = new Map<string, Row>();
  const out: Row[] = [];
  const twins: Row[] = [];
  for (const r of rows) {
    const key = cols.map((c) => String(r[c])).join("|");
    const first = cols.every((c) => r[c] != null) ? seen.get(key) : undefined;
    if (!first) out.push(r);
    else if (table === "Essay") out.push({ ...r, batchId: null });
    else {
      if (table === "LessonProgress") first.completedAt ??= r.completedAt;
      twins.push(r);
    }
    if (!first) seen.set(key, r);
  }
  return { rows: out, twins };
}
