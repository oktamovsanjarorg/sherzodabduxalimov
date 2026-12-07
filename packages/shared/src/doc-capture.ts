/**
 * Hujjat (esse varog'i) ni ilova ichidagi kamera bilan suratga olish uchun sof hisob-kitoblar:
 * ekrandagi A4 ramka, uni video piksellariga o'girish, yorug'lik/tiniqlik va telefon qiyaligi bo'yicha maslahat.
 * DOM'ga bog'liq emas, shuning uchun testlanadi.
 */

/** A4 varoq: balandlik / kenglik */
export const A4_RATIO = Math.SQRT2;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Ekrandagi ramka: tik A4, ekran kengligining ~86% i, pastdagi tugmalarga joy qoldirib (bottomReserve px).
 */
export function guideFrame(screenW: number, screenH: number, bottomReserve = 150, topReserve = 70): Rect {
  const availH = Math.max(0, screenH - bottomReserve - topReserve);
  const w = Math.min(screenW * 0.86, availH / A4_RATIO);
  const h = w * A4_RATIO;
  return { x: (screenW - w) / 2, y: topReserve + (availH - h) / 2, w, h };
}

/**
 * object-fit: cover bilan ko'rsatilgan videoda ekran to'rtburchagini video piksellariga o'giradi.
 * pad — har tomondan qo'shimcha zaxira (ramka o'lchamiga nisbatan): varoq chetlari kesilib qolmasin.
 */
export function screenRectToVideo(r: Rect, screenW: number, screenH: number, videoW: number, videoH: number, pad = 0.04): Rect {
  const scale = Math.max(screenW / videoW, screenH / videoH);
  const offX = (videoW * scale - screenW) / 2;
  const offY = (videoH * scale - screenH) / 2;
  const px = r.w * pad;
  const py = r.h * pad;
  const x0 = Math.max(0, (r.x - px + offX) / scale);
  const y0 = Math.max(0, (r.y - py + offY) / scale);
  const x1 = Math.min(videoW, (r.x + r.w + px + offX) / scale);
  const y1 = Math.min(videoH, (r.y + r.h + py + offY) / scale);
  return { x: Math.round(x0), y: Math.round(y0), w: Math.round(x1 - x0), h: Math.round(y1 - y0) };
}

/** RGBA piksellardan kulrang (luma) massiv */
export function toGray(rgba: ArrayLike<number>, w: number, h: number): Float32Array {
  const g = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) g[i] = 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2];
  return g;
}

/**
 * O'rtacha yorug'lik (luma, 0-255). Tiniqlik avtomatik o'lchanmaydi: Laplasian qiymati matn miqdoriga bog'liq,
 * bo'sh qog'oz ham "xira" chiqadi. Buning o'rniga o'quvchi har suratni ko'rib, qabul qiladi yoki qayta oladi.
 */
export function meanBrightness(gray: ArrayLike<number>): number {
  let sum = 0;
  for (let i = 0; i < gray.length; i++) sum += gray[i];
  return gray.length ? sum / gray.length : 0;
}

export interface Tilt {
  /** DeviceOrientation beta (old-orqa, gradus) */
  beta: number;
  /** DeviceOrientation gamma (chap-o'ng, gradus) */
  gamma: number;
}

export const CAPTURE_LIMITS = { dark: 70, tilt: 12 };

export type CaptureIssue = "dark" | "tilt";

export const CAPTURE_HINTS: Record<CaptureIssue | "ok", string> = {
  dark: "Qorong'i — yorug'roq joyga o'ting yoki chiroqni yoqing",
  tilt: "Telefonni varoqqa parallel, tekis tuting",
  ok: "Yaxshi — suratga oling",
};

/**
 * Telefon stol ustidagi varoqqa parallelmi: ekran pastga qaramay yuqoriga qaragan, ikkala burchak ~0.
 * Qiyalik ma'lumoti yo'q (sensor/ruxsat yo'q) bo'lsa — tekshirilmaydi.
 */
export function isLevel(t: Tilt | null, limit = CAPTURE_LIMITS.tilt): boolean {
  if (!t) return true;
  return Math.abs(t.beta) <= limit && Math.abs(t.gamma) <= limit;
}

/** Eng muhim muammo (yoki "ok"): avval yorug'lik, keyin qiyalik */
export function captureAdvice(brightness: number | null, tilt: Tilt | null): CaptureIssue | "ok" {
  if (brightness !== null && brightness < CAPTURE_LIMITS.dark) return "dark";
  if (!isLevel(tilt)) return "tilt";
  return "ok";
}
