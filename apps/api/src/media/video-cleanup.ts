import type { Prisma, PrismaClient } from "@onatili/db";
import { rm } from "node:fs/promises";
import type { MediaPaths } from "./paths";

/** Yuklashni qolgan joyidan davom ettirish uchun shuncha kun kutiladi */
export const STALE_VIDEO_DAYS = 7;

/**
 * Yarim qolgan (UPLOADING) yuklashlar 7 kundan keyin diskdan va bazadan ketadi (har biri 8 GB gacha).
 * Tayyorlab boʻlmagan (FAILED) videoga TEGILMAYDI: u ustoz toʻliq yuklagan fayl, faqat ustozning oʻzi oʻchiradi.
 * Dars joyida qoladi, faqat video oʻrni boʻshaydi. Korzinkadagi darsning videosiga tegilmaydi: dars tiklansa, unga havola kerak.
 */
export async function cleanupStaleVideos(prisma: PrismaClient, paths: MediaPaths, now = Date.now()): Promise<number> {
  const where: Prisma.VideoWhereInput = { status: "UPLOADING", updatedAt: { lt: new Date(now - STALE_VIDEO_DAYS * 86_400_000) } };
  const videos = await prisma.video.findMany({ where, select: { id: true, status: true, originalName: true, receivedBytes: true }, take: 50 });
  let removed = 0;
  for (const v of videos) {
    if (await prisma.trashItem.count({ where: { videoIds: { has: v.id } } })) continue;
    // Shartli: shu orada ustoz yuklashni davom ettirgan boʻlsa, oʻchmaydi
    const { count } = await prisma.video.deleteMany({ where: { ...where, id: v.id } });
    if (!count) continue;
    await rm(paths.dir(v.id), { recursive: true, force: true });
    await prisma.auditLog.create({
      data: {
        action: "video.expire",
        entity: "Video",
        entityId: v.id,
        meta: { name: v.originalName, status: v.status, bytes: Number(v.receivedBytes) },
      },
    });
    removed++;
  }
  return removed;
}

/** Tayyorlab boʻlmadi: chala boʻlaklar va kalit darhol ketadi, asl fayl «Qayta urinish» uchun qoladi */
export async function dropPartialOutput(paths: MediaPaths, id: string): Promise<void> {
  await rm(paths.hls(id), { recursive: true, force: true });
  await rm(paths.key(id), { force: true });
  await rm(paths.keyInfo(id), { force: true });
}
