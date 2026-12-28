import type { PrismaClient } from "@onatili/db";
import { backfillPageImages } from "./page-image";
import { shrinkOldPages } from "./page-shrink";
import type { MediaPaths } from "./paths";
import { cleanupStaleVideos } from "./video-cleanup";

/** Media papkasini tartibda saqlash (worker, har soatda). Bitta qadam xatosi qolganini toʻxtatmaydi */
export async function mediaHousekeeping(prisma: PrismaClient, paths: MediaPaths, shrinkOld: boolean, now = new Date()) {
  const step = <T>(what: string, run: Promise<T>) => run.catch((e: Error) => (console.error(`[cron] ${what}:`, e.message), null));

  const stale = await step("chala videolar", cleanupStaleVideos(prisma, paths));
  if (stale) console.log(`[cron] chala qolgan videolar: ${stale} ta oʻchirildi`);

  // Rasm ishlari faqat tunda (Toshkent 01–05), oz-ozdan: worker'ni band qilmaslik uchun
  const tashkentHour = (now.getUTCHours() + 5) % 24;
  if (tashkentHour < 1 || tashkentHour >= 5) return;
  // T-01: eski varaqlarning kichik nusxasi
  const made = await step("varaq nusxalari", backfillPageImages(prisma, paths.root));
  if (made) console.log(`[cron] varaq nusxalari: ${made} ta yaratildi`);
  if (!shrinkOld) return;
  const s = await step("eski varaqlarni siqish", shrinkOldPages(prisma, paths.root));
  if (s && s.done + s.kept)
    console.log(`[cron] eski varaqlar siqildi: ${s.done} ta, ${(s.saved / 1048576).toFixed(1)} MB boʻshadi, ${s.kept} ta oʻzgarishsiz qoldi`);
}
