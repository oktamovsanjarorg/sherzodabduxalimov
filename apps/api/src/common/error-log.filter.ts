import { ArgumentsHost, Catch, HttpException } from "@nestjs/common";
import { BaseExceptionFilter } from "@nestjs/core";

/** 500 xatoning bitta qatorli logi: usul, yo'l (query'siz), foydalanuvchi ID va stack. So'rov tanasi yozilmaydi (shaxsiy ma'lumot). */
export function formatServerError(req: { method?: string; url?: string; user?: { sub?: string } } | undefined, e: unknown): string {
  const path = (req?.url ?? "?").split("?")[0];
  const stack = e instanceof Error ? (e.stack ?? e.message) : String(e);
  return `[500] ${req?.method ?? "?"} ${path} user=${req?.user?.sub ?? "-"} ${stack.replace(/\n\s*/g, " | ")}`;
}

@Catch()
export class ErrorLogFilter extends BaseExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    // HttpException (4xx va 5xx HTTP) o'zi ma'lum; faqat kutilmagan xatolar yoziladi
    if (!(exception instanceof HttpException)) {
      const req = host.getType() === "http" ? host.switchToHttp().getRequest() : undefined;
      console.error(formatServerError(req, exception));
    }
    super.catch(exception, host);
  }
}
