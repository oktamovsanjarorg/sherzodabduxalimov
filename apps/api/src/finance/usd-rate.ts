import { request } from "node:https";

/** Markaziy bank dollar kursi (so'm). Kuniga bir necha marta yangilanadi; bilib bo'lmasa — oxirgi ma'lum qiymat yoki null */
let cache: { rate: number; at: number } | null = null;
const TTL = 6 * 3600_000;

function fetchCbu(): Promise<number | null> {
  return new Promise((resolve) => {
    const req = request({ host: "cbu.uz", path: "/uz/arkhiv-kursov-valyut/json/USD/", method: "GET", family: 4, timeout: 10_000 }, (res) => {
      const parts: Buffer[] = [];
      res.on("data", (c: Buffer) => parts.push(c));
      res.on("end", () => {
        try {
          const rate = Number((JSON.parse(Buffer.concat(parts).toString("utf8")) as { Rate?: string }[])[0]?.Rate);
          resolve(Number.isFinite(rate) && rate > 0 ? rate : null);
        } catch {
          resolve(null);
        }
      });
      res.on("error", () => resolve(null));
    });
    req.on("timeout", () => req.destroy());
    req.on("error", () => resolve(null));
    req.end();
  });
}

export async function cbuUsdRate(): Promise<number | null> {
  if (cache && Date.now() - cache.at < TTL) return cache.rate;
  const rate = await fetchCbu();
  if (rate) cache = { rate, at: Date.now() };
  return rate ?? cache?.rate ?? null;
}
