/**
 * Video worker: navbatdan vazifa oladi va ffmpeg bilan shifrlangan HLS yasaydi.
 * Alohida jarayon (konteyner): API'ni og'ir ffmpeg ishi sekinlashtirmasligi uchun.
 */
import { PrismaClient } from "@onatili/db";
import { Queue, Worker } from "bullmq";
import { essayAi as essayAiSetup, gptOnly } from "./ai/essay/setup";
import { ESSAY_AI_QUEUE, type AnyEssayAiJob, createEssayAiQueue } from "./ai/queue";
import { runAbsenceAsks } from "./absence/ask-runner";
import { runSubscriptionReminders } from "./billing/reminders";
import { isPaused, ownerAlerts, PauseGate, pauseOnAccountError, watchEssayAi, watchOpenaiBalance } from "./essays/ai-pause";
import { gradeEssayJob, markEssayFailed } from "./essays/ai-runner";
import { gradeOfflineEssayJob, markOfflineEssayFailed } from "./external/offline-essay-runner";
import { VOICE_QUEUE, type VoiceJob } from "./voice/queue";
import { markVoiceFailed, processVoice } from "./voice/voice-runner";
import { archiveStale } from "./students/inbox-archive";
import { purgeExpiredTrash } from "./trash/trash.service";
import { announceReleaseNotes } from "./release/announce-notes";
import { sendGreeting } from "./greeting/greeting";
import { readFile, rm } from "node:fs/promises";
import { resolve } from "node:path";
import { isRecordGone } from "./common/record-gone";
import { loadEnv } from "./config/env";
import { MediaPaths } from "./media/paths";
import { VIDEO_QUEUE, redisConnection, type TranscodeJob } from "./media/queue";
import { transcode } from "./media/transcode";
import { NOTIFY_QUEUE, createNotifyQueue, type NotifyJob } from "./notify/notify.service";
import { deleteTelegramMessage, editTelegramMessage, sendTelegramDocument, sendTelegramMessage, sendTelegramVoice } from "./notify/telegram";
import { logBotOut, logNotifyFailure, logNotifyJob } from "./notify/chat-log";
import { deepseekBalance } from "./ai/deepseek";
import { openaiBalance } from "./finance/ai-finance";
import { setAiUsageSink } from "./ai/usage";
import { ANNOUNCE_QUEUE, isRecalled, recordDelivery, recordFinalFailure, runAnnouncement, type AnnounceJob } from "./announce/announce-runner";
import { mediaHousekeeping } from "./media/housekeeping";
import { dropPartialOutput } from "./media/video-cleanup";

const env = loadEnv();
const prisma = new PrismaClient();
const paths = new MediaPaths(env.MEDIA_DIR);
const keepOriginal = process.env.KEEP_ORIGINAL === "true";

const worker = new Worker<TranscodeJob>(
  VIDEO_QUEUE,
  async (job) => {
    const { videoId } = job.data;
    const v = await prisma.video.findUnique({ where: { id: videoId } });
    if (!v) return void (await rm(paths.dir(videoId), { recursive: true, force: true })); // o'chirilgan: ffmpeg yozib ulgurgan bo'laklar ham ketadi
    console.log(`[worker] ${videoId} boshlandi: ${v.originalName}`);
    await prisma.video.update({ where: { id: videoId }, data: { status: "PROCESSING", processingPct: 0, error: null } });

    let lastWrite = 0;
    const result = await transcode(paths, videoId, (pct) => {
      // DB'ni har soniyadan tez-tez yangilamaymiz
      if (Date.now() - lastWrite < 3000) return;
      lastWrite = Date.now();
      void prisma.video.update({ where: { id: videoId }, data: { processingPct: pct } }).catch(() => {});
      void job.updateProgress(pct);
    });

    await prisma.video.update({
      where: { id: videoId },
      data: { status: "READY", processingPct: 100, durationSec: result.durationSec, variants: result.variants },
    });
    // Agar darsning davomiyligi kiritilmagan bo'lsa, video davomiyligini qo'yamiz
    await prisma.lesson.updateMany({ where: { videoId, durationSec: null }, data: { durationSec: result.durationSec } });
    if (!keepOriginal) await rm(paths.original(videoId), { force: true });
    console.log(`[worker] ${videoId} tayyor: ${result.variants.join(",")}, ${result.durationSec}s`);
  },
  {
    connection: redisConnection(env.REDIS_URL),
    prefix: env.QUEUE_PREFIX,
    concurrency: 1, // 4 yadroli server: bir vaqtda bitta video
    lockDuration: 120_000,
  },
);

worker.on("failed", async (job, err) => {
  if (!job) return;
  const final = job.attemptsMade >= (job.opts.attempts ?? 1);
  console.error(`[worker] ${job.data.videoId} xato (${job.attemptsMade}-urinish):`, err.message);
  if (final) {
    await dropPartialOutput(paths, job.data.videoId).catch(() => {});
    await prisma.video
      .update({ where: { id: job.data.videoId }, data: { status: "FAILED", error: err.message.slice(0, 500), processingPct: null } })
      .catch(() => {});
  }
});

worker.on("ready", () => console.log(`[worker] tayyor, navbat: ${env.QUEUE_PREFIX}:${VIDEO_QUEUE}`));

/** Telegram xabarlari (davomat, tasdiqlash). Telegram limiti: ~30 xabar/s, biz 20 dan oshirmaymiz. */
const notifier = new Worker<NotifyJob>(
  NOTIFY_QUEUE,
  async (job) => {
    const d = job.data;
    if (await isRecalled(prisma, d)) return;
    if (d.document) {
      const r = await sendTelegramDocument(env.BOT_TOKEN, d.chatId, Buffer.from(d.document.base64, "base64"), d.document.name, d.text);
      if (r.ok) return;
      // 403/400: bot bloklangan yoki chat yo'q, 413: fayl katta: qayta urinish befoyda
      if (r.status === 403 || r.status === 400 || r.status === 413) return void console.warn(`[notify] hujjat ${d.chatId}: ${r.status} ${r.description}`);
      throw new Error(`Telegram ${r.status}: ${r.description ?? ""}`);
    }
    const extra = env.TELEGRAM_RICH === "1" ? d.extra : { ...d.extra, rich: undefined };
    const r = d.deleteMessageId
      ? await deleteTelegramMessage(env.BOT_TOKEN, d.chatId, d.deleteMessageId)
      : d.editMessageId
        ? await editTelegramMessage(env.BOT_TOKEN, d.chatId, d.editMessageId, d.text, extra?.rich)
        : await sendTelegramMessage(env.BOT_TOKEN, d.chatId, d.text, d.button, d.keyboard, extra);
    if (r.ok || r.status === 403 || r.status === 400) await recordDelivery(prisma, job, r);
    // Aynan yuborilayotganda e'lon qaytarib olindi: bu nusxa ham o'chiriladi
    if (r.ok && r.messageId && (await isRecalled(prisma, d)))
      await notifyQueue.add("delete", { chatId: d.chatId, text: "", deleteMessageId: r.messageId, recipientId: d.recipientId });
    // Yozishma tarixi: bot shu odamga nima yuborgani (xato bo'lsa ham xabar yuborilishi to'xtamaydi)
    if (r.ok) await logNotifyJob(prisma, d, r.fileId).catch((e: Error) => console.warn(`[chat-log] ${e.message}`));
    if (r.ok && d.notice && r.messageId) {
      await prisma.staffNotice
        .create({ data: { kind: d.notice.kind, refId: d.notice.refId, chatId: BigInt(d.chatId), messageId: r.messageId } })
        .catch(() => {});
    }
    if (r.ok) {
      if (job.data.attendanceId) {
        await prisma.attendance.update({ where: { id: job.data.attendanceId }, data: { notifiedAt: new Date() } }).catch(() => {});
      }
      return;
    }
    // 403: foydalanuvchi botni bloklagan yoki hech qachon /start bosmagan: qayta urinish befoyda
    if (r.status === 403 || r.status === 400) {
      await logNotifyFailure(prisma, d, r.status, r.description).catch(() => {});
      console.warn(`[notify] ${job.data.chatId}: ${r.status} ${r.description}`);
      return;
    }
    throw new Error(`Telegram ${r.status}: ${r.description ?? ""}${r.retryAfter ? ` (retry ${r.retryAfter}s)` : ""}`);
  },
  { connection: redisConnection(env.REDIS_URL), prefix: env.QUEUE_PREFIX, concurrency: 5, limiter: { max: 20, duration: 1000 } },
);
notifier.on("failed", (job, err) => {
  console.error(`[notify] ${job?.data.chatId} xato:`, err.message.replace(/bot\d+:[\w-]+/g, "bot***"));
  void recordFinalFailure(prisma, job, err);
});

/** Obuna eslatmalari: har soatda (to'lov jadvali) */
const CRON_QUEUE = "billing-cron";
const notifyQueue = createNotifyQueue(env.REDIS_URL, env.QUEUE_PREFIX);
/** Egalarga AI hisobi haqida xabar ($1 qoldi, mablag' tugadi): har biri bir marta */
const alerts = ownerAlerts(prisma, (chatId, text) => notifyQueue.add("send", { chatId, text }));
// Deploy'dan keyin: platformadagi yangiliklar ustozlarga (staging'da o'chiq: RELEASE_NOTES=0)
if (env.RELEASE_NOTES === "1")
  void announceReleaseNotes(prisma, (chatId, text) => notifyQueue.add("send", { chatId, text }))
    .then((n) => n && console.log(`[release] ${n} ta yangilik ustozlarga yuborildi`))
    .catch((e) => console.error(`[release] ${e instanceof Error ? e.message : e}`));
/** Hisob tiklangach to'xtagan esselarni qayta navbatga qo'yish uchun */
const essayQueue = createEssayAiQueue(env.REDIS_URL, env.QUEUE_PREFIX);
const gate = new PauseGate();

/** E'lonlar: rejalashtirilgan vaqtda (yoki darhol) auditoriyani aniqlab, Telegram navbatiga tarqatadi */
const announcer = new Worker<AnnounceJob>(
  ANNOUNCE_QUEUE,
  (job) => runAnnouncement(prisma, notifyQueue, env.MINIAPP_URL?.replace(/\/$/, ""), job.data.announcementId),
  { connection: redisConnection(env.REDIS_URL), prefix: env.QUEUE_PREFIX, concurrency: 1 },
);
announcer.on("failed", (job, err) => console.error(`[announce] ${job?.data.announcementId} xato:`, err.message));
// AI sarfi (tokenlar) bazaga: hisob-kitob bo'limi uchun
setAiUsageSink(async (r) => {
  await prisma.aiUsage.create({ data: r });
  // OpenAI qoldiqni API orqali bermaydi: so'rov o'tsa, hisob tiklangan. Bir soat kutiladi: tugash chegarasida ba'zi so'rovlar o'tib turadi
  if (r.provider === "openai") await alerts.reset("gpt", ["empty", "key"], 3600_000);
});

const cronQueue = new Queue(CRON_QUEUE, { prefix: env.QUEUE_PREFIX, connection: redisConnection(env.REDIS_URL) });
void cronQueue
  .upsertJobScheduler("subscription-reminders", { every: 3600_000 }, { name: "reminders", opts: { removeOnComplete: 50, removeOnFail: 50 } })
  .catch((e) => console.error("[cron] rejalashtirib boʻlmadi:", e.message));
const cron = new Worker(
  CRON_QUEUE,
  async () => {
    const r = await runSubscriptionReminders(
      prisma,
      (chatId, text, button) => notifyQueue.add("send", { chatId: String(chatId), text, button }),
      env.MINIAPP_URL,
    );
    if (r.sent) console.log(`[cron] obuna eslatmalari: ${r.sent} ta yuborildi`);
    const greeted = await sendGreeting(prisma, (chatId, text, button) => notifyQueue.add("send", { chatId, text, button }), env.MINIAPP_URL).catch(
      (e: Error) => (console.error("[cron] tabrik:", e.message), false),
    );
    if (greeted) console.log("[cron] tabrik xabari yuborildi");
    const purged = await purgeExpiredTrash(prisma, env.MEDIA_DIR);
    if (purged) console.log(`[cron] korzinka: ${purged} ta yozuv muddati oʻtib butunlay oʻchirildi`);
    const archived = await archiveStale(prisma);
    if (archived) console.log(`[cron] ${archived} ta faolsiz soʻrov arxivga olindi`);
    const ai = await watchEssayAi({
      apiKey: essayAiSetup(env) ? env.DEEPSEEK_API_KEY : undefined,
      gptOnly: gptOnly(env) && !!essayAiSetup(env),
      prisma,
      queue: essayQueue,
      alerts,
      gate,
    }).catch((e: Error) => {
      console.error("[cron] AI hisobini tekshirib boʻlmadi:", e.message);
      return null;
    });
    if (ai?.requeued) console.log(`[cron] AI hisobi tiklandi: ${ai.requeued} ta toʻxtagan esse qayta tekshiruvga`);
    await watchOpenaiBalance(alerts, () => openaiBalance(prisma, env.OPENAI_ADMIN_KEY)).catch((e: Error) =>
      console.error("[cron] OpenAI qoldigʻini tekshirib boʻlmadi:", e.message),
    );
    // Hisob-kitob: DeepSeek qoldig'i soatiga bir marta (haqiqiy sarf shu qoldiq kamayishidan)
    if (env.DEEPSEEK_API_KEY) {
      const usd = await deepseekBalance(env.DEEPSEEK_API_KEY).catch(() => null);
      if (usd !== null) await prisma.aiBalance.create({ data: { provider: "deepseek", usd } });
    }
    // Oxirida: tunda rasm siqish bir necha daqiqa olishi mumkin, eslatmalar kutib qolmasin
    await mediaHousekeeping(prisma, paths, env.MEDIA_SHRINK_OLD === "1");
  },
  { connection: redisConnection(env.REDIS_URL), prefix: env.QUEUE_PREFIX, concurrency: 1 },
);
cron.on("failed", (_job, err) => console.error("[cron] xato:", err.message));

/** «Nega kelmadi?»: har daqiqada vaqti kelganlar yuboriladi (belgilangandan 5 daqiqa keyin, javobsizlariga ertasi kuni bir marta) */
const ABSENCE_QUEUE = "absence-ask";
const absenceQueue = new Queue(ABSENCE_QUEUE, { prefix: env.QUEUE_PREFIX, connection: redisConnection(env.REDIS_URL) });
void absenceQueue
  .upsertJobScheduler("absence-ask", { every: 60_000 }, { name: "ask", opts: { removeOnComplete: 20, removeOnFail: 50 } })
  .catch((e) => console.error("[absence] rejalashtirib boʻlmadi:", e.message));
const absence = new Worker(
  ABSENCE_QUEUE,
  async () => {
    const r = await runAbsenceAsks(prisma, (jobs) => notifyQueue.addBulk(jobs));
    if (r.first || r.again) console.log(`[absence] sababi soʻraldi: ${r.first} ta, qayta: ${r.again} ta`);
  },
  { connection: redisConnection(env.REDIS_URL), prefix: env.QUEUE_PREFIX, concurrency: 1 },
);
absence.on("failed", (_job, err) => console.error("[absence] xato:", err.message));

/** Esse varoqlari (faqat MEDIA_DIR/essays ichidan; offline test essesi essays/external da) */
async function essayImages(paths: string[]) {
  const root = resolve(env.MEDIA_DIR, "essays");
  return Promise.all(
    paths.map(async (p) => {
      const abs = resolve(env.MEDIA_DIR, p);
      if (!abs.startsWith(root + "/")) throw new Error("bad essay path");
      const data = await readFile(abs);
      return { mime: data[0] === 0x89 ? "image/png" : data[0] === 0x52 ? "image/webp" : "image/jpeg", data };
    }),
  );
}

/**
 * AI esse tekshiruvi (GPT + DeepSeek, 4 bosqich: tahlil + savodxonlik → qayta tekshiruv → taqriz). Bir vaqtda 3 ta: API limitlari va xarajat nazorati uchun.
 * Bot essesi ({essayId}) va offline test essesi ({externalEssayId}) bitta navbatda.
 */
async function gradeAnyEssay(data: AnyEssayAiJob) {
  const ai = essayAiSetup(env);
  if (!ai) throw new Error("AI oʻchirilgan");
  const { read, locate } = ai;
  const deps = {
    grade: ai.grade,
    read: read && (async (paths: string[]) => read(await essayImages(paths))),
    locate: locate && (async (paths: string[], phrases: string[]) => locate(await essayImages(paths), phrases)),
  };
  if ("externalEssayId" in data) {
    // Eski (avtomatik) vazifa qolgan bo'lsa: AI endi faqat ustoz bosganda ishlaydi
    if (data.auto) return;
    const total = await gradeOfflineEssayJob(prisma, data.externalEssayId, deps);
    if (total !== null) console.log(`[essay-ai] offline ${data.externalEssayId}: ${total} ball (taxminiy)`);
    return;
  }
  const total = await gradeEssayJob(
    prisma,
    data.essayId,
    deps.grade,
    (chatId, text, button) => notifyQueue.add("send", { chatId: String(chatId), text, button }),
    env.MINIAPP_URL,
    deps.read,
    deps.locate,
  );
  if (total !== null) console.log(`[essay-ai] ${data.essayId}: ${total} ball`);
}
const essayAi = new Worker<AnyEssayAiJob>(
  ESSAY_AI_QUEUE,
  // AI hisobi to'xtagan bo'lsa (mablag' tugagan) esse chala saqlanmaydi: vazifa qayta urinilmay to'xtatiladi, egalarga xabar boradi
  async (job) => {
    gate.check();
    await gradeAnyEssay(job.data).catch((e: unknown) => {
      // Esse navbatda turganda o'chirilgan: xato emas, ish o'tkazib yuboriladi
      if (isRecordGone(e)) {
        console.warn(`[essay-ai] ${JSON.stringify(job.data)} (ish ${job.id}): yozuv oʻchirilgan, oʻtkazib yuborildi`);
        return;
      }
      throw pauseOnAccountError(e, alerts, gate);
    });
  },
  // Qo'lyozma o'qish band modellarda bir necha daqiqa olishi mumkin
  { connection: redisConnection(env.REDIS_URL), prefix: env.QUEUE_PREFIX, concurrency: 3, lockDuration: 600_000 },
);
essayAi.on("failed", async (job, err) => {
  if (!job) return;
  const last = isPaused(err.message) || job.attemptsMade >= (job.opts.attempts ?? 1);
  if ("externalEssayId" in job.data) {
    console.error(`[essay-ai] offline ${job.data.externalEssayId} xato (${job.attemptsMade}-urinish):`, err.message);
    if (last) await markOfflineEssayFailed(prisma, job.data.externalEssayId, err.message).catch(() => {});
    return;
  }
  console.error(`[essay-ai] ${job.data.essayId} xato (${job.attemptsMade}-urinish):`, err.message);
  if (last) await markEssayFailed(prisma, job.data.essayId, err.message).catch(() => {});
});

const voice = new Worker<VoiceJob>(
  VOICE_QUEUE,
  async (job) => {
    const r = await processVoice(prisma, env.MEDIA_DIR, job.data.voiceId, (chatId, ogg, caption, durationSec) =>
      sendTelegramVoice(env.BOT_TOKEN, String(chatId), ogg, { caption, durationSec: durationSec ?? undefined }).then(async (r) => {
        if (r.ok) await logBotOut(prisma, String(chatId), caption ?? "", { kind: "voice", fileId: r.voiceFileId }).catch(() => {});
        return r;
      }),
    );
    if (r) console.log(`[voice] ${job.data.voiceId}: ${r.durationSec ?? "?"} s, yuborildi`);
  },
  { connection: redisConnection(env.REDIS_URL), prefix: env.QUEUE_PREFIX, concurrency: 2, lockDuration: 120_000 },
);
voice.on("failed", async (job, err) => {
  if (job && job.attemptsMade >= (job.opts.attempts ?? 1)) await markVoiceFailed(prisma, job.data.voiceId, err.message).catch(() => {});
});

const shutdown = async () => {
  await voice.close();
  await announcer.close();
  await essayAi.close();
  await essayQueue.close();
  await absence.close();
  await absenceQueue.close();
  await cron.close();
  await cronQueue.close();
  await notifyQueue.close();
  await notifier.close();
  await worker.close();
  await prisma.$disconnect();
  process.exit(0);
};
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
