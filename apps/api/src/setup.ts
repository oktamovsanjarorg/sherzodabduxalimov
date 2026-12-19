import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { MAX_RECEIPT_BYTES, MAX_VOICE_BYTES, UPLOAD_CHUNK_BYTES } from "@onatili/shared";
import { HttpAdapterHost } from "@nestjs/core";
import { ErrorLogFilter } from "./common/error-log.filter";
import { registerRateLimit } from "./rate-limit";

/** main.ts va testlar uchun umumiy sozlash */
export async function configureApp(app: NestFastifyApplication, opts: { rateLimit?: boolean } = {}) {
  app.setGlobalPrefix("api");
  app.useGlobalFilters(new ErrorLogFilter(app.get(HttpAdapterHost).httpAdapter));
  if (opts.rateLimit !== false) await registerRateLimit(app);
  // Video bo'laklari: xom baytlar (application/octet-stream)
  app
    .getHttpAdapter()
    .getInstance()
    .addContentTypeParser("application/octet-stream", { parseAs: "buffer", bodyLimit: UPLOAD_CHUNK_BYTES + 1024 }, (_req, body, done) => done(null, body));
  // To'lov cheki rasmi: xom baytlar. Haqiqiy turi serverda baytlardan tekshiriladi.
  app
    .getHttpAdapter()
    .getInstance()
    .addContentTypeParser(["image/jpeg", "image/png", "image/webp"], { parseAs: "buffer", bodyLimit: MAX_RECEIPT_BYTES }, (_req, body, done) =>
      done(null, body),
    );
  // Ustozning ovozli izohi: xom audio baytlari (turi ffmpeg o'girishda tekshiriladi)
  app
    .getHttpAdapter()
    .getInstance()
    .addContentTypeParser(/^audio\//, { parseAs: "buffer", bodyLimit: MAX_VOICE_BYTES }, (_req, body, done) => done(null, body));
}
