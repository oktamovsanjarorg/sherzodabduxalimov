import { request } from "node:https";
import { recordAiUsage } from "./usage";

export interface HttpReply {
  status: number;
  json: unknown;
}

/** AI provayderiga JSON so'rov. IPv4 majburiy: serverda IPv6 ishlamaydi. Javob JSON bo'lmasa — json: null. */
function send(method: "GET" | "POST", host: string, path: string, apiKey: string, body: object | null, timeoutMs: number): Promise<HttpReply> {
  const data = body ? JSON.stringify(body) : null;
  const headers: Record<string, string | number> = { authorization: `Bearer ${apiKey}` };
  if (data !== null) Object.assign(headers, { "content-type": "application/json", "content-length": Buffer.byteLength(data) });
  return new Promise((resolve, reject) => {
    const req = request({ host, path, method, family: 4, timeout: timeoutMs, headers }, (res) => {
      // Bo'laklar bayt bo'yicha yig'iladi: satrga alohida o'girilsa, bo'lak chegarasidagi harf (’, o‘) buziladi
      const parts: Buffer[] = [];
      res.on("data", (c: Buffer) => parts.push(c));
      res.on("error", reject);
      res.on("end", () => {
        const status = res.statusCode ?? 0;
        try {
          const json: unknown = JSON.parse(Buffer.concat(parts).toString("utf8"));
          // Sarf hisobi: muvaffaqiyatli javobdagi tokenlar (model nomi so'rovdan)
          if (status === 200 && body) recordAiUsage(host, (body as { model?: string }).model, json);
          resolve({ status, json });
        } catch {
          resolve({ status, json: null });
        }
      });
    });
    req.on("timeout", () => req.destroy(new Error("AI timeout")));
    req.on("error", reject);
    req.end(data ?? undefined);
  });
}

export const postJson = (host: string, path: string, apiKey: string, body: object, timeoutMs: number) => send("POST", host, path, apiKey, body, timeoutMs);
export const getJson = (host: string, path: string, apiKey: string, timeoutMs: number) => send("GET", host, path, apiKey, null, timeoutMs);

/** Vaqtincha xato: bir marta qayta urinishga arziydi */
export const RETRY_STATUS = new Set([429, 500, 502, 503, 504]);
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
