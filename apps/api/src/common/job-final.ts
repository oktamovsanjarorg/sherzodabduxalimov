import type { Job } from "bullmq";

/**
 * Vazifa qayta urinilmaydi: urinishlari tugagan yoki worker ikki marta o'chib qolgani uchun BullMQ uni yopgan (stalled).
 * Ikkinchisida attemptsMade hali to'lmagan bo'ladi, faqat finishedOn qo'yiladi.
 */
export const isFinal = (job: Pick<Job, "attemptsMade" | "opts" | "finishedOn">) => job.attemptsMade >= (job.opts.attempts ?? 1) || !!job.finishedOn;
