import { Body, Controller, HttpCode, Post, Req } from "@nestjs/common";
import { clientErrorKey, clientErrorSchema, ErrorThrottle } from "@onatili/shared";
import type { FastifyRequest } from "fastify";
import { Public } from "../auth/decorators";

/** Loki'da qidirish uchun bitta qatorli log: `{container="onatili-api"} |= "[client-error]"` */
export function formatClientError(e: { app: string; version: string; page: string; message: string; stack?: string }): string {
  const stack = e.stack ? ` | ${e.stack.replace(/\s*\n\s*/g, " | ")}` : "";
  return `[client-error] app=${e.app} v=${e.version} page=${e.page} ${e.message.replace(/\s+/g, " ")}${stack}`;
}

/** Brauzerdagi xatolar (oq ekran, JS xatosi): logga yoziladi, Loki'da ko'rinadi. Daqiqasiga 5 ta (IP bo'yicha), takrorlar bir marta. */
@Controller("client-errors")
export class ClientErrorsController {
  private readonly throttles = new Map<string, ErrorThrottle>();

  @Public()
  @Post()
  @HttpCode(204)
  report(@Body() body: unknown, @Req() req: FastifyRequest) {
    const parsed = clientErrorSchema.safeParse(body);
    if (!parsed.success) return;
    const ip = String(req.headers["x-real-ip"] ?? req.ip);
    let throttle = this.throttles.get(ip);
    if (!throttle) {
      // Xotira to'lib ketmasligi uchun: juda ko'p IP bo'lsa eskilari tashlanadi
      if (this.throttles.size > 5000) this.throttles.clear();
      throttle = new ErrorThrottle();
      this.throttles.set(ip, throttle);
    }
    if (!throttle.allow(clientErrorKey(parsed.data))) return;
    console.error(formatClientError(parsed.data));
  }
}
