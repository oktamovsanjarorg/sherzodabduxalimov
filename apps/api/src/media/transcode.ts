import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdir, rm, writeFile } from "node:fs/promises";
import type { MediaPaths } from "./paths";

export interface ProbeResult {
  durationSec: number;
  height: number;
  hasAudio: boolean;
}

function run(cmd: string, args: string[], onStdout?: (line: string) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";
    let buf = "";
    p.stdout.on("data", (d: Buffer) => {
      const s = d.toString();
      out += s;
      if (onStdout) {
        buf += s;
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        lines.forEach(onStdout);
      }
    });
    p.stderr.on("data", (d: Buffer) => (err = (err + d.toString()).slice(-4000)));
    p.on("error", reject);
    p.on("close", (code) => (code === 0 ? resolve(out) : reject(new Error(`${cmd} ${code}: ${err.trim().split("\n").slice(-3).join(" | ")}`))));
  });
}

export async function probe(file: string): Promise<ProbeResult> {
  const json = JSON.parse(await run("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type,height:format=duration", "-of", "json", file])) as {
    streams?: { codec_type: string; height?: number }[];
    format?: { duration?: string };
  };
  const video = json.streams?.find((s) => s.codec_type === "video");
  if (!video?.height) throw new Error("Faylda video oqimi topilmadi");
  return {
    durationSec: Math.round(Number(json.format?.duration ?? 0)),
    height: video.height,
    hasAudio: Boolean(json.streams?.some((s) => s.codec_type === "audio")),
  };
}

export interface Variant {
  name: string;
  height: number;
  /** Bitreyt chegarasi (kbit/s): oddiy darsda yetib bormaydi, shovqinli yozuv hajmni shishirib yubormasligi uchun */
  maxrate: number;
}

/** Manba sifatiga qarab variantlar: kichik videoni kattalashtirmaymiz */
export function pickVariants(height: number): Variant[] {
  if (height >= 720)
    return [
      { name: "720p", height: 720, maxrate: 1500 },
      { name: "480p", height: 480, maxrate: 700 },
    ];
  if (height >= 480) return [{ name: "480p", height: 480, maxrate: 700 }];
  return [{ name: "360p", height: height - (height % 2), maxrate: 500 }];
}

/** HLS boʻlagi uzunligi; har boʻlak boshida bitta kalit kadr (doska va slaydda hajmning katta qismi kalit kadrlarga ketardi) */
const SEGMENT_SEC = 6;

/**
 * Dars videosi (doska, slayd, gapirayotgan odam) uchun kodlash. 2026-12-28 da namunalarda oʻlchangan:
 * avvalgi sozlamaga (veryfast, crf 23/24, 48 kadrda kalit kadr, 128k stereo) nisbatan hajm ~40–50% kichik, matn oʻqilishi bir xil.
 */
export function encodeArgs(v: Variant, hasAudio: boolean): string[] {
  return [
    ...["-map", "0:v:0", ...(hasAudio ? ["-map", "0:a:0"] : [])],
    // 60 kadrli telefon va ekran yozuvlari: darsga 30 yetadi
    ...["-vf", `scale=-2:${v.height}`, "-fpsmax", "30"],
    ...["-c:v", "libx264", "-preset", "fast", "-crf", "27", "-maxrate", `${v.maxrate}k`, "-bufsize", `${v.maxrate * 2}k`],
    ...["-profile:v", "main", "-pix_fmt", "yuv420p"],
    ...["-force_key_frames", `expr:gte(t,n_forced*${SEGMENT_SEC})`, "-g", "600", "-sc_threshold", "0"],
    // Nutq uchun mono 64k yetarli
    ...(hasAudio ? ["-c:a", "aac", "-b:a", "64k", "-ac", "1"] : []),
  ];
}

/**
 * original.bin dan AES-128 shifrlangan HLS yasaydi.
 * Kalit hls/ papkasidan tashqarida saqlanadi va faqat token bilan /api/media/:id/key orqali beriladi.
 */
export async function transcode(paths: MediaPaths, id: string, onProgress: (pct: number) => void) {
  const src = paths.original(id);
  const info = await probe(src);
  const variants = pickVariants(info.height);

  await rm(paths.hls(id), { recursive: true, force: true });
  const key = randomBytes(16);
  const iv = randomBytes(16).toString("hex");
  await writeFile(paths.key(id), key, { mode: 0o600 });
  // keyinfo: 1-qator: pleylistga yoziladigan URI (API keyin qayta yozadi); 2-qator: kalit fayli; 3-qator: IV
  await writeFile(paths.keyInfo(id), `key\n${paths.key(id)}\n${iv}\n`, { mode: 0o600 });

  await Promise.all(variants.map((v) => mkdir(paths.variantDir(id, v.name), { recursive: true })));
  // Hamma sifat bitta ffmpeg'da: manba bir marta ochiladi, vaqt tejaladi
  const args = [
    ...["-y", "-hide_banner", "-loglevel", "error", "-nostdin", "-progress", "pipe:1", "-i", src],
    ...variants.flatMap((v) => {
      const dir = paths.variantDir(id, v.name);
      return [
        ...encodeArgs(v, info.hasAudio),
        ...["-hls_time", String(SEGMENT_SEC), "-hls_playlist_type", "vod", "-hls_key_info_file", paths.keyInfo(id)],
        ...["-hls_segment_filename", `${dir}/seg_%04d.ts`, `${dir}/index.m3u8`],
      ];
    }),
  ];
  const totalUs = Math.max(1, info.durationSec) * 1_000_000;
  let lastPct = -1;
  await run("ffmpeg", args, (line) => {
    const m = /^out_time_us=(\d+)/.exec(line);
    if (!m) return;
    const pct = Math.min(99, Math.floor((Number(m[1]) / totalUs) * 100));
    if (pct !== lastPct) {
      lastPct = pct;
      onProgress(pct);
    }
  });

  await rm(paths.keyInfo(id), { force: true });
  return { durationSec: info.durationSec, variants: variants.map((v) => v.name) };
}
