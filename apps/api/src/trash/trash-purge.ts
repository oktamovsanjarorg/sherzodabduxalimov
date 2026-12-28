import type { PrismaClient } from "@onatili/db";
import { rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { removePageFiles } from "../media/page-image";

type Row = Record<string, unknown>;

/** Diskdagi fayllar: esse rasmlari (bot, offline test, sinov to'plami), to'lov cheklari, ovozli izohlar */
export function filesOf(payload: Record<string, Row[]>) {
  const files: string[] = [];
  for (const e of [...(payload.Essay ?? []), ...(payload.ExternalEssay ?? []), ...(payload.GoldEssay ?? [])])
    files.push(...((e.imageUrls as string[] | null) ?? []));
  for (const p of payload.Payment ?? []) if (p.receiptUrl) files.push(String(p.receiptUrl));
  for (const v of payload.VoiceNote ?? []) for (const k of ["originalPath", "oggPath", "m4aPath"]) if (v[k]) files.push(String(v[k]));
  return files;
}

/** Faqat MEDIA_DIR ichidagi fayllar o'chiriladi; dars videosi — boshqa darsga ulanmagan bo'lsa */
export async function purgeFiles(prisma: Pick<PrismaClient, "video" | "lesson">, mediaRoot: string, item: { files: string[]; videoIds: string[] }) {
  const inside = (rel: string) => {
    const p = resolve(join(mediaRoot, rel));
    return p.startsWith(mediaRoot + "/") ? p : null;
  };
  for (const f of item.files) {
    const p = inside(f);
    if (!p) continue;
    // Esse varagʻining kichik nusxasi ham ketadi (avval diskda egasiz qolardi)
    await (f.startsWith("essays/") ? removePageFiles(p) : rm(p, { force: true })).catch(() => {});
  }
  for (const v of item.videoIds) {
    if (await prisma.lesson.count({ where: { videoId: v } })) continue;
    await prisma.video.deleteMany({ where: { id: v } });
    const p = inside(`videos/${v}`);
    if (p) await rm(p, { recursive: true, force: true }).catch(() => {});
  }
}

/** Worker (har soat): 30 kundan oshganlarini fayllari bilan butunlay o'chiradi */
export async function purgeExpiredTrash(prisma: PrismaClient, mediaDir: string) {
  const root = resolve(mediaDir);
  const items = await prisma.trashItem.findMany({
    where: { purgeAt: { lt: new Date() } },
    select: { id: true, kind: true, title: true, entityId: true, rows: true, files: true, videoIds: true },
    take: 50,
  });
  for (const it of items) {
    await prisma.trashItem.delete({ where: { id: it.id } });
    await purgeFiles(prisma, root, it);
    await trashAudit(prisma, null, "trash.expire", it);
  }
  return items.length;
}

/** Korzinkadan chiqish (tiklash, butunlay o'chirish, muddati o'tishi) audit jurnaliga: keyin «qayerga ketdi» savoli qolmasin */
export function trashAudit(
  prisma: Pick<PrismaClient, "auditLog">,
  actorId: string | null,
  action: string,
  item: { kind: string; title: string; entityId: string; rows: number },
) {
  return prisma.auditLog.create({
    data: { actorId, action, entity: "TrashItem", entityId: item.entityId, meta: { kind: item.kind, title: item.title, rows: item.rows } },
  });
}
