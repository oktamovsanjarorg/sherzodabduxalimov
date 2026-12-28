import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { makeSmall, readPage, removePageFiles, savePage, smallRel } from "../src/media/page-image";

let dir: string;
let file: string;
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "page-"));
  file = join(dir, "1.jpg");
  // Shovqinli katta rasm: JPEG hajmi katta bo'lsin
  const raw = Buffer.alloc(3000 * 4000 * 3);
  for (let i = 0; i < raw.length; i++) raw[i] = (i * 7919) % 251;
  await writeFile(
    file,
    await sharp(raw, { raw: { width: 3000, height: 4000, channels: 3 } })
      .jpeg({ quality: 90 })
      .toBuffer(),
  );
});
afterAll(() => rm(dir, { recursive: true, force: true }));

describe("varaq rasmi", () => {
  it("kichik nusxa 1600 px, asli o'zgarmaydi; full=1 asliga qaytadi", async () => {
    expect(smallRel("a/1.jpg")).toBe("a/1.w1600.webp");
    expect(await makeSmall(file)).toBe(true);
    const meta = await sharp(await readFile(smallRel(file))).metadata();
    expect(meta.format).toBe("webp");
    expect(Math.max(meta.width ?? 0, meta.height ?? 0)).toBe(1600);
    const small = await readPage(file, false);
    const orig = await readPage(file, true);
    expect(small?.webp).toBe(true);
    expect(orig?.webp).toBe(false);
    expect(orig!.data.length).toBeGreaterThan(small!.data.length);
    expect(sharp(orig!.data).metadata()).resolves.toMatchObject({ width: 3000, height: 4000 });
  });

  it("kichik nusxa yo'q bo'lsa asli qaytadi; o'chirganda ikkalasi ketadi", async () => {
    await removePageFiles(file);
    expect(await readPage(file, false)).toBeNull();
    await expect(stat(smallRel(file))).rejects.toThrow();
  });
});

describe("yangi varaqni saqlash", () => {
  it("JPEG o'sha o'lchamdagi WebP bo'lib yoziladi, kichik nusxasi bilan", async () => {
    const jpeg = await sharp({ create: { width: 1700, height: 2200, channels: 3, background: "#eee", noise: { type: "gaussian", mean: 200, sigma: 12 } } })
      .jpeg({ quality: 90 })
      .toBuffer();
    const base = join(dir, "yangi", "10"); // papka hali yo'q: savePage o'zi ochadi
    expect(await savePage(base, jpeg, "jpg")).toBe("webp");
    const saved = await readFile(`${base}.webp`);
    expect(saved.length).toBeLessThan(jpeg.length);
    await expect(sharp(saved).metadata()).resolves.toMatchObject({ format: "webp", width: 1700, height: 2200 });
    await expect(sharp(await readFile(smallRel(`${base}.webp`))).metadata()).resolves.toMatchObject({ height: 1600 });
    await expect(stat(`${base}.jpg`)).rejects.toThrow();
  });

  it("telefon burilishi (EXIF) rasmning o'ziga qo'llanadi", async () => {
    const jpeg = await sharp({ create: { width: 800, height: 600, channels: 3, background: "#eee", noise: { type: "gaussian", mean: 200, sigma: 12 } } })
      .withMetadata({ orientation: 6 })
      .jpeg({ quality: 95 })
      .toBuffer();
    expect(await savePage(join(dir, "11"), jpeg, "jpg")).toBe("webp");
    await expect(sharp(await readFile(join(dir, "11.webp"))).metadata()).resolves.toMatchObject({ width: 600, height: 800 });
  });

  it("siqib bo'lmasa yoki WebP kelsa, baytlar o'zgarmaydi", async () => {
    const broken = Buffer.from([0xff, 0xd8, 0xff, 1, 2, 3]);
    expect(await savePage(join(dir, "12"), broken, "jpg")).toBe("jpg");
    expect(await readFile(join(dir, "12.jpg"))).toEqual(broken);
    const webp = await sharp({ create: { width: 300, height: 300, channels: 3, background: "red" } })
      .webp({ quality: 100 })
      .toBuffer();
    expect(await savePage(join(dir, "13"), webp, "webp")).toBe("webp");
    expect(await readFile(join(dir, "13.webp"))).toEqual(webp);
  });
});
