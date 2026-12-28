import { PrismaClient } from "@onatili/db";
import { mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readPage, smallRel } from "../src/media/page-image";
import { shrinkOldPages } from "../src/media/page-shrink";
import { MediaPaths } from "../src/media/paths";
import { encodeArgs, pickVariants } from "../src/media/transcode";
import { cleanupStaleVideos, dropPartialOutput } from "../src/media/video-cleanup";
import { purgeFiles } from "../src/trash/trash-purge";

const prisma = new PrismaClient();
const P = "e2emedia";
const TG = 900000951n;
let dir: string;
let jpeg: Buffer;
const exists = (p: string) =>
  stat(p).then(
    () => true,
    () => false,
  );

async function cleanup() {
  await prisma.trashItem.deleteMany({ where: { entityId: { startsWith: P } } });
  await prisma.auditLog.deleteMany({ where: { entityId: { startsWith: P } } });
  await prisma.video.deleteMany({ where: { id: { startsWith: P } } });
  await prisma.user.deleteMany({ where: { telegramId: TG } });
}

beforeAll(async () => {
  await cleanup();
  dir = await mkdtemp(join(tmpdir(), "housekeeping-"));
  jpeg = await sharp({ create: { width: 900, height: 1200, channels: 3, background: "#eee", noise: { type: "gaussian", mean: 200, sigma: 12 } } })
    .jpeg({ quality: 90 })
    .toBuffer();
});
afterAll(async () => {
  await cleanup();
  await rm(dir, { recursive: true, force: true });
  await prisma.$disconnect();
});

describe("eski varaqlarni siqish", () => {
  const put = async (rel: string, data: Buffer) => {
    await mkdir(dirname(join(dir, rel)), { recursive: true });
    await writeFile(join(dir, rel), data);
    return rel;
  };

  it("faqat bahosi yakunlangan esse: nomi o'sha, ichi WebP; qayta ishga tushsa hech narsa qilmaydi", async () => {
    const user = await prisma.user.create({ data: { telegramId: TG, firstName: "Media", role: "STUDENT" } });
    const review = { create: { source: "TEACHER" as const, criteria: [], totalScore: 20 } };
    const essay = async (key: string, data: Buffer, over: object) => {
      const rel = await put(`essays/${P}-${key}/1.jpg`, data);
      await prisma.essay.create({ data: { userId: user.id, mode: "TEACHER", prompt: "Vatan", imageUrls: [rel], ...over } });
      return join(dir, rel);
    };
    const done = await essay("done", jpeg, { status: "REVIEWED", reviews: review });
    const ai = await essay("ai", jpeg, { mode: "AI", status: "AI_CHECKED" });
    const broken = await essay("broken", Buffer.from([0xff, 0xd8, 0xff, 9, 9]), { status: "REVIEWED", reviews: review });
    const untouched = [
      await essay("recheck", jpeg, { status: "AI_CHECKING", reviews: review }),
      await essay("queue", jpeg, { status: "SUBMITTED" }),
      await essay("entered", jpeg, { mode: "AI", status: "AI_CHECKED", enteredById: user.id }), // ustoz bahosi kutilmoqda
    ];

    const r = await shrinkOldPages(prisma, dir);
    expect(r).toMatchObject({ done: 2, kept: 1 });
    for (const f of [done, ai]) {
      const page = await readPage(f, true);
      expect(page!.data.length).toBeLessThan(jpeg.length);
      await expect(sharp(page!.data).metadata()).resolves.toMatchObject({ format: "webp", width: 900, height: 1200 });
      expect(await readdir(dirname(f))).toEqual(["1.jpg"]); // vaqtinchalik fayl qolmaydi
    }
    expect(r.saved).toBe(2 * (jpeg.length - (await stat(done)).size));
    for (const f of untouched) expect((await readFile(f)).equals(jpeg)).toBe(true);
    expect((await stat(broken)).size).toBe(5);

    expect(await shrinkOldPages(prisma, dir)).toEqual({ done: 0, saved: 0, kept: 0 });
  });

  it("korzinkadan butunlay o'chganda varaqning kichik nusxasi ham ketadi", async () => {
    const rel = await put(`essays/${P}-trash/1.jpg`, jpeg);
    await put(smallRel(rel), jpeg);
    await purgeFiles(prisma, dir, { files: [rel], videoIds: [] });
    expect(await readdir(join(dir, `essays/${P}-trash`))).toEqual([]);
  });
});

describe("chala qolgan videolar", () => {
  const id = (k: string) => `${P}video${k}`.padEnd(24, "0");
  const old = new Date(Date.now() - 8 * 86_400_000);

  it("faqat 7 kundan eski UPLOADING ketadi; yangisi, tayyori, FAILED va korzinkadagisi qoladi", async () => {
    const paths = new MediaPaths(dir);
    const video = async (k: string, status: "UPLOADING" | "FAILED" | "READY", updatedAt: Date) => {
      await prisma.video.create({ data: { id: id(k), status, originalName: "dars.mp4", sizeBytes: 10n, updatedAt } });
      await mkdir(paths.dir(id(k)), { recursive: true });
      await writeFile(paths.original(id(k)), "x");
    };
    await video("a", "UPLOADING", old);
    await video("b", "FAILED", old);
    await video("c", "UPLOADING", new Date());
    await video("d", "READY", old);
    await video("e", "UPLOADING", old);
    await prisma.trashItem.create({
      data: { kind: "LESSON", entityId: `${P}-lesson`, title: "Dars", payload: {}, videoIds: [id("e")], purgeAt: new Date(Date.now() + 86_400_000) },
    });

    expect(await cleanupStaleVideos(prisma, paths)).toBe(1);
    const left = await prisma.video.findMany({ where: { id: { startsWith: P } }, select: { id: true }, orderBy: { id: "asc" } });
    expect(left.map((v) => v.id)).toEqual([id("b"), id("c"), id("d"), id("e")]);
    const onDisk = await Promise.all(["a", "b", "c", "d", "e"].map((k) => exists(paths.dir(id(k)))));
    expect(onDisk).toEqual([false, true, true, true, true]);
    expect(await prisma.auditLog.count({ where: { action: "video.expire", entityId: { startsWith: P } } })).toBe(1);
  });

  it("tayyorlash yiqilsa chala bo'laklar ketadi, asl fayl qayta urinish uchun qoladi", async () => {
    const paths = new MediaPaths(dir);
    await mkdir(paths.variantDir(id("c"), "720p"), { recursive: true });
    await writeFile(paths.key(id("c")), "k");
    await dropPartialOutput(paths, id("c"));
    expect(await readdir(paths.dir(id("c")))).toEqual(["original.bin"]);
  });
});

describe("dars videosi sozlamasi", () => {
  it("bo'lak va kalit kadr oralig'i bir xil, bitreyt chegarali, ovozsiz videoda ovoz argumenti yo'q", () => {
    const [hd] = pickVariants(1080);
    const args = encodeArgs(hd, true).join(" ");
    expect(args).toContain("scale=-2:720");
    expect(args).toContain("-maxrate 1500k");
    expect(args).toContain("n_forced*6");
    expect(encodeArgs(hd, false).join(" ")).not.toContain("aac");
    expect(pickVariants(480).map((v) => v.name)).toEqual(["480p"]);
  });
});
