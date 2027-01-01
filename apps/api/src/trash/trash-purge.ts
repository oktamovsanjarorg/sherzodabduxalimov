import type { Prisma, PrismaClient } from "@onatili/db";

type Row = Record<string, unknown>;

/** Oʻchirilgan yozuvning diskda qoladigan fayllari: esse rasmlari (bot, offline test, sinov to'plami), to'lov cheklari, ovozli izohlar */
export function filesOf(payload: Record<string, Row[]>) {
  const files: string[] = [];
  for (const e of [...(payload.Essay ?? []), ...(payload.ExternalEssay ?? []), ...(payload.GoldEssay ?? [])])
    files.push(...((e.imageUrls as string[] | null) ?? []));
  for (const p of payload.Payment ?? []) if (p.receiptUrl) files.push(String(p.receiptUrl));
  for (const v of payload.VoiceNote ?? []) for (const k of ["originalPath", "oggPath", "m4aPath"]) if (v[k]) files.push(String(v[k]));
  return files;
}

/** Korzinkadan chiqish (tiklash) audit jurnaliga: keyin «qayerga ketdi» savoli qolmasin */
export function trashAudit(
  prisma: Pick<PrismaClient, "auditLog">,
  actorId: string | null,
  action: string,
  item: { kind: string; title: string; entityId: string; rows: number },
  /** Hisoblar birlashgani uchun ortiqcha chiqqan qatorlar: tiklanmadi, nusxasi shu yerda qoladi */
  twins: Record<string, Row[]> = {},
) {
  return prisma.auditLog.create({
    data: {
      actorId,
      action,
      entity: "TrashItem",
      entityId: item.entityId,
      meta: { kind: item.kind, title: item.title, rows: item.rows, ...(Object.keys(twins).length ? { twins } : {}) } as Prisma.InputJsonObject,
    },
  });
}
