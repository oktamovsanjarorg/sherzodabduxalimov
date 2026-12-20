import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import rateLimit from "@fastify/rate-limit";
import { validateInitData } from "@onatili/shared/server";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { ENV, type Env } from "./config/env";

const TELEGRAM_LOGIN = "/api/auth/telegram";
/** Bitta Telegram foydalanuvchisi daqiqasiga necha marta kira oladi */
const LOGIN_PER_USER = 30;
/** Bitta IP'dan Telegram orqali kirish: bitta Wi-Fi yoki operator NAT'i ortidagi butun guruh sig'ishi kerak */
const LOGIN_PER_IP = 300;
/** Qolgan kirish yo'llari (bir martalik admin havolasi): kodni tanlab topib bo'lmasin */
const AUTH_PER_IP = 30;
const REQUESTS_PER_IP = 600;

const tooMany = () => ({ statusCode: 429, message: "Juda koʻp soʻrov. Bir daqiqadan keyin qayta urinib koʻring." });

/** Haqiqiy IP nginx'dan X-Real-IP orqali keladi */
const clientIp = (req: FastifyRequest) => String(req.headers["x-real-ip"] ?? req.ip);

/**
 * Har guruhning hisobi alohida: oddiy so'rovlar kirish chegarasini yemaydi.
 * req.url emas, route manzili olinadi: "/api/auth/admin%2Dlink" kabi yozuv chegarani aylanib o'tmasin.
 */
function bucket(req: FastifyRequest): { name: string; max: number } {
  const route = req.routeOptions.url ?? "";
  if (route === TELEGRAM_LOGIN) return { name: "login", max: LOGIN_PER_IP };
  if (route.startsWith("/api/auth/")) return { name: "auth", max: AUTH_PER_IP };
  return { name: "api", max: REQUESTS_PER_IP };
}

/** Imzosi tekshirilgan Telegram ID. Imzosiz ID hisobga olinmaydi: begona odam birovning chegarasini to'ldirib qo'ya olmasin */
function verifiedTelegramId(body: unknown, env: Env): string {
  const initData = (body as { initData?: unknown } | null)?.initData;
  if (typeof initData !== "string") return "";
  try {
    return String(validateInitData(initData, env.BOT_TOKEN, env.INIT_DATA_MAX_AGE_SEC).user.id);
  } catch {
    return "";
  }
}

/** So'rovlar soni chegarasi, 1 daqiqalik oyna: IP bo'yicha hamma so'rovga, Telegram orqali kirishda qo'shimcha har foydalanuvchiga */
export async function registerRateLimit(app: NestFastifyApplication) {
  const env = app.get<Env>(ENV);
  await app.register(rateLimit as never, {
    timeWindow: "1 minute",
    max: (req: FastifyRequest) => bucket(req).max,
    keyGenerator: (req: FastifyRequest) => `${bucket(req).name}:${clientIp(req)}`,
    allowList: (req: FastifyRequest) => req.url === "/api/health",
    errorResponseBuilder: tooMany,
  });

  const fastify = app.getHttpAdapter().getInstance() as unknown as FastifyInstance;
  const perUser = fastify.createRateLimit({
    max: LOGIN_PER_USER,
    keyGenerator: (req) => verifiedTelegramId(req.body, env),
    allowList: (_req, id) => id === "",
  });
  // initData so'rov tanasida: shuning uchun tana o'qilgandan keyin (preHandler) tekshiriladi
  fastify.addHook("preHandler", async (req, reply) => {
    if (req.routeOptions.url !== TELEGRAM_LOGIN) return;
    const limit = await perUser(req);
    if (limit.isAllowed || !limit.isExceeded) return;
    reply.header("retry-after", limit.ttlInSeconds);
    throw tooMany();
  });
}
