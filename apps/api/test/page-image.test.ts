import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { makeSmall, readPage, removePageFiles, smallRel } from "../src/media/page-image";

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
