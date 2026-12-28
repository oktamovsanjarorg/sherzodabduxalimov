import type { PrismaClient } from "@onatili/db";
import { open, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import sharp from "sharp";
import { toPageWebp } from "./page-image";

export interface ShrinkResult {
  done: number;
  /** Boʻshagan joy, bayt */
  saved: number;
  /** Kichraymagan yoki ochilmagan: asli joyida qoldi */
  kept: number;
}

/** Kichraymagan rasmlar: shu jarayon davomida qayta urinilmaydi (worker qayta ishga tushsa, yana bir marta sinaladi) */
const skip = new Set<string>();

/**
 * Eski varaqlarning aslini tejamli WebP'ga almashtiradi (MEDIA_SHRINK_OLD=1). Har chaqiruvda koʻpi bilan `limit` ta.
 * Fayl nomi (jumladan .jpg kengaytmasi) OʻZGARMAYDI: baza va korzinkadagi yoʻllar joyida qoladi, turi baytlardan aniqlanadi (sniffImage).
 * Shu sabab takror ishga tushish xavfsiz: WebP boʻlib qolgan fayl oʻtkazib yuboriladi.
 */
export async function shrinkOldPages(prisma: PrismaClient, mediaDir: string, limit = 100): Promise<ShrinkResult> {
  const root = resolve(mediaDir);
  const r: ShrinkResult = { done: 0, saved: 0, kept: 0 };
  for (const rel of await gradedPages(prisma)) {
    const abs = resolve(join(root, rel));
    if (!abs.startsWith(join(root, "essays") + "/") || skip.has(abs) || (await isWebpOrGone(abs))) continue;
    const saved = await shrinkPage(abs).catch((e: Error) => (console.error(`[media] ${rel} siqilmadi, asli qoldi:`, e.message), 0));
    if (saved > 0) {
      r.done++;
      r.saved += saved;
    } else {
      r.kept++;
      skip.add(abs);
    }
    if (r.done + r.kept >= limit) break;
  }
  return r;
}

/** Faqat bahosi yakunlangan esselar: AI yoki ustoz hali ishlayotganiga tegilmaydi */
async function gradedPages(prisma: PrismaClient): Promise<string[]> {
  const orderBy = { createdAt: "asc" } as const;
  const select = { imageUrls: true } as const;
  const [bot, offline] = await Promise.all([
    prisma.essay.findMany({
      where: {
        imageUrls: { isEmpty: false },
        status: { not: "AI_CHECKING" },
        // Ustoz baholagan yoki oʻquvchi oʻzi AI'ga yuborgan (ustoz bahosi kutilmaydi)
        OR: [{ reviews: { some: { source: "TEACHER" } } }, { mode: "AI", enteredById: null, status: "AI_CHECKED" }],
      },
      orderBy,
      select,
    }),
    prisma.externalEssay.findMany({
      where: { imageUrls: { isEmpty: false }, status: { not: "CHECKING" }, result: { essayScore: { not: null } } },
      orderBy,
      select,
    }),
  ]);
  return [...bot, ...offline].flatMap((e) => e.imageUrls);
}

/** Yangi fayl yoniga yozilib, diskdan qayta ochib tekshirilgachgina eskisining oʻrniga oʻtadi. Boʻshagan bayt qaytadi (0 — tegilmadi) */
export async function shrinkPage(abs: string): Promise<number> {
  const before = await stat(abs);
  const src = await readFile(abs);
  const webp = await toPageWebp(src);
  if (!webp) return 0;
  const tmp = `${abs}.tmp`;
  try {
    await writeFile(tmp, webp, { flush: true });
    if (!(await samePicture(src, await readFile(tmp)))) throw new Error("yangi nusxa asliga oʻxshamadi");
    // Shu orada varaq oʻchirilgan yoki almashgan boʻlsa, tegilmaydi (stat xato beradi yoki farq qiladi)
    const now = await stat(abs);
    if (now.mtimeMs !== before.mtimeMs || now.size !== before.size) throw new Error("fayl shu orada oʻzgardi");
    await rename(tmp, abs); // atomar: oʻqiyotganlar yo eskisini, yo yangisini toʻliq koʻradi
  } finally {
    await rm(tmp, { force: true });
  }
  return src.length - webp.length;
}

/** Oʻlchami bir xil va rasm toʻliq ochiladi; piksellar farqi (kul rang, 0–255) siqish chegarasida */
async function samePicture(a: Buffer, b: Buffer): Promise<boolean> {
  const raw = (x: Buffer) => sharp(x).rotate().greyscale().raw().toBuffer({ resolveWithObject: true });
  const [p, q] = await Promise.all([raw(a), raw(b)]);
  if (p.info.width !== q.info.width || p.info.height !== q.info.height || p.data.length !== q.data.length) return false;
  let diff = 0;
  for (let i = 0; i < p.data.length; i++) diff += Math.abs(p.data[i] - q.data[i]);
  return diff / p.data.length < 8;
}

async function isWebpOrGone(abs: string): Promise<boolean> {
  const f = await open(abs, "r").catch(() => null);
  if (!f) return true;
  try {
    const head = Buffer.alloc(12);
    await f.read(head, 0, 12, 0);
    return head.toString("ascii", 0, 4) === "RIFF" && head.toString("ascii", 8, 12) === "WEBP";
  } finally {
    await f.close();
  }
}
