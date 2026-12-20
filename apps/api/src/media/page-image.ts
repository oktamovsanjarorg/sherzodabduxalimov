import type { PrismaClient } from "@onatili/db";
import { access, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import sharp from "sharp";

/** Varaq rasmining kichik nusxasi: asl faylning yonida `<nom>.w1600.webp` */
export const PAGE_SMALL_PX = 1600;
export const smallRel = (rel: string) => rel.replace(/\.[a-z0-9]+$/i, "") + ".w1600.webp";

/** Kichik nusxa yaratadi (EXIF aylantirilgan, 1600 px dan kattalashtirilmaydi). Xato bo'lsa asl rasm qoladi */
export async function makeSmall(originalAbs: string, data?: Buffer): Promise<boolean> {
  try {
    const src = data ?? (await readFile(originalAbs));
    const out = await sharp(src)
      .rotate()
      .resize({ width: PAGE_SMALL_PX, height: PAGE_SMALL_PX, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 75 })
      .toBuffer();
    await writeFile(smallRel(originalAbs), out);
    return true;
  } catch (e) {
    console.error("[media] varaq nusxasini yaratib boʻlmadi:", (e as Error).message);
    return false;
  }
}

/** Varaq baytlari: full=false bo'lsa (ro'yxat, natija) kichik nusxa, bo'lmasa yoki full=true bo'lsa asli */
export async function readPage(originalAbs: string, full: boolean): Promise<{ webp: boolean; data: Buffer } | null> {
  if (!full) {
    const small = await readFile(smallRel(originalAbs)).catch(() => null);
    if (small) return { webp: true, data: small };
  }
  const data = await readFile(originalAbs).catch(() => null);
  return data ? { webp: false, data } : null;
}

/** Varoq o'chirilganda kichik nusxasi ham o'chadi */
export async function removePageFiles(originalAbs: string): Promise<void> {
  await rm(originalAbs, { force: true });
  await rm(smallRel(originalAbs), { force: true });
}

const exists = (p: string) =>
  access(p).then(
    () => true,
    () => false,
  );

/** Bir martalik: kichik nusxasi yo'q eski rasmlar. Har chaqiruvda ko'pi bilan `limit` ta, worker'ni band qilmaslik uchun */
export async function backfillPageImages(prisma: PrismaClient, mediaDir: string, limit = 25): Promise<number> {
  const root = resolve(mediaDir);
  const [a, b] = await Promise.all([
    prisma.essay.findMany({ where: { imageUrls: { isEmpty: false } }, select: { imageUrls: true } }),
    prisma.externalEssay.findMany({ where: { imageUrls: { isEmpty: false } }, select: { imageUrls: true } }),
  ]);
  let done = 0;
  for (const rel of [...a, ...b].flatMap((x) => x.imageUrls)) {
    const abs = resolve(join(root, rel));
    if (!abs.startsWith(join(root, "essays") + "/") || (await exists(smallRel(abs))) || !(await exists(abs))) continue;
    await mkdir(dirname(abs), { recursive: true });
    await makeSmall(abs);
    if (++done >= limit) break;
  }
  return done;
}
