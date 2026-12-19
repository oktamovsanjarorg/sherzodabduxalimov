import { z } from "zod";

/**
 * Brauzer xatolarini serverga yuborish (POST /api/client-errors). Faqat texnik ma'lumot:
 * xato matni, stek, sahifa yo'li (query va # siz) va versiya. Foydalanuvchi kiritgan matn yuborilmaydi.
 */
export const CLIENT_ERROR_APPS = ["miniapp", "admin"] as const;
/** Bitta IP'dan daqiqasiga eng ko'pi bilan shuncha xato qabul qilinadi (server va brauzer ikkalasida) */
export const CLIENT_ERROR_PER_MINUTE = 5;

export const clientErrorSchema = z.object({
  app: z.enum(CLIENT_ERROR_APPS),
  message: z.string().max(500),
  stack: z.string().max(2000).optional(),
  page: z.string().max(200),
  version: z.string().max(40),
});
export type ClientErrorInput = z.infer<typeof clientErrorSchema>;

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n) : s);

/** Sahifa manzilidan faqat yo'l qoladi: query va # da shaxsiy ma'lumot (token, initData) bo'lishi mumkin */
export function safePagePath(href: string): string {
  const noQuery = href.split(/[?#]/)[0] ?? "";
  try {
    return clip(new URL(noQuery, "http://x").pathname, 200);
  } catch {
    return clip(noQuery, 200);
  }
}

/** Xatodan yuboriladigan tana yasaydi (uzunlik cheklangan, sahifa tozalangan) */
export function buildClientError(app: ClientErrorInput["app"], error: unknown, page: string, version: string): ClientErrorInput {
  const e = error instanceof Error ? error : undefined;
  const message = clip(e ? `${e.name}: ${e.message}` : String(error), 500);
  return { app, message, stack: e?.stack ? clip(e.stack, 2000) : undefined, page: safePagePath(page), version: clip(version, 40) };
}

/** Bir xil xatoni takror yubormaslik uchun kalit (xabar + sahifa + stekning boshi) */
export function clientErrorKey(e: Pick<ClientErrorInput, "app" | "message" | "page" | "stack">): string {
  return `${e.app}|${e.page}|${e.message}|${(e.stack ?? "").slice(0, 200)}`;
}

/**
 * Chegara va takrorlarni birlashtirish: oyna ichida daqiqasiga `limit` ta, bir xil kalit bir marta.
 * `allow` rad etsa xato tashlanadi (yoziladi emas). `now` testlar uchun.
 */
export class ErrorThrottle {
  private times: number[] = [];
  private seen = new Map<string, number>();
  constructor(
    private readonly limit = CLIENT_ERROR_PER_MINUTE,
    private readonly windowMs = 60_000,
  ) {}

  allow(key: string, now = Date.now()): boolean {
    this.times = this.times.filter((t) => now - t < this.windowMs);
    for (const [k, t] of this.seen) if (now - t >= this.windowMs) this.seen.delete(k);
    if (this.seen.has(key) || this.times.length >= this.limit) return false;
    this.seen.set(key, now);
    this.times.push(now);
    return true;
  }
}
