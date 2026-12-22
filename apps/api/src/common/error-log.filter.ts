import { ArgumentsHost, Catch, HttpException } from "@nestjs/common";
import { BaseExceptionFilter } from "@nestjs/core";

/** 500 xatoning bitta qatorli logi: usul, yo'l (query'siz), foydalanuvchi ID va stack. So'rov tanasi yozilmaydi (shaxsiy ma'lumot). */
export function formatServerError(req: { method?: string; url?: string; user?: { sub?: string } } | undefined, e: unknown): string {
  const path = (req?.url ?? "?").split("?")[0];
  const stack = e instanceof Error ? (e.stack ?? e.message) : String(e);
  return `[500] ${req?.method ?? "?"} ${path} user=${req?.user?.sub ?? "-"} ${stack.replace(/\n\s*/g, " | ")}`;
}

/** 400 xatoning logi: qaysi yo'l, qaysi maydon, nega. Tana yozilmaydi; xabardagi uzun raqamlar (telefon) yashiriladi */
export function formatBadRequest(req: { method?: string; url?: string; user?: { sub?: string } } | undefined, e: HttpException): string {
  const body = e.getResponse();
  const { message, field } = (typeof body === "string" ? { message: body } : body) as { message?: unknown; field?: unknown };
  const text = String(message ?? e.message)
    .replace(/\s+/g, " ")
    .replace(/\d{7,}/g, "***")
    .slice(0, 200);
  return `[400] ${req?.method ?? "?"} ${(req?.url ?? "-").split("?")[0]} user=${req?.user?.sub ?? "-"} field=${field ? String(field) : "-"} ${text}`;
}

@Catch()
export class ErrorLogFilter extends BaseExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    // 400: foydalanuvchi nimani saqlay olmagani ko'rinsin. Qolgan HttpException o'zi ma'lum
    const req = host.getType() === "http" ? host.switchToHttp().getRequest() : undefined;
    if (!(exception instanceof HttpException)) console.error(formatServerError(req, exception));
    else if (exception.getStatus() === 400) console.warn(formatBadRequest(req, exception));
    super.catch(exception, host);
  }
}
