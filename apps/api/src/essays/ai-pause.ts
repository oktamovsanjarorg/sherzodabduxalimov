import { Prisma, type PrismaClient } from "@onatili/db";
import { ESSAY_AI_PAUSED } from "@onatili/shared";
import { type Queue, UnrecoverableError } from "bullmq";
import { AiAccountError, accountReason } from "../ai/account";
import { reviewerBalance } from "../ai/deepseek";
import type { AnyEssayAiJob } from "../ai/queue";
import { esc } from "../notify/telegram";

/**
 * AI hisobi to'xtaganda (mablag' tugagan, kalit yaroqsiz) esse chala baholanmaydi: AI_FAILED bo'lib kutib turadi,
 * aiError shu belgi bilan boshlanadi. Hisob tiklangach (har soatgi tekshiruv) o'zi qayta navbatga qo'yiladi.
 */
export const PAUSE_MARK = "[hisob] ";
export const isPaused = (message: string) => message.startsWith(PAUSE_MARK);

/** Qoldiq shunga tushganda egalarga bir marta ogohlantirish (USD) */
export const LOW_BALANCE_USD = 1;
/** To'xtagan esselar shu qoldiqdan boshlab qayta yuboriladi: kam bo'lsa GPT bosqichlariga pul bekorga ketadi va yana to'xtaydi */
const REQUEUE_MIN_USD = 1;
const REQUEUE_BATCH = 30;
const REQUEUE_WINDOW_MS = 7 * 86400_000;

type Provider = AiAccountError["provider"];
/** low — $1 qoldi, empty — mablag' tugadi, key — kalit yoki ruxsat xatosi */
type AlertKind = "low" | "empty" | "key";

export interface AiAlerts {
  /** Bir holat haqida faqat bir marta yuboriladi (true — hozir yuborildi), hisob tiklanguncha takrorlanmaydi */
  send(provider: Provider, kind: AlertKind, text: string): Promise<boolean>;
  /** Hisob tiklandi: shu holatlar haqida keyingi safar yana ogohlantiriladi. olderThanMs — faqat shundan eski belgilar */
  reset(provider: Provider, kinds: AlertKind[], olderThanMs?: number): Promise<unknown>;
}

/** To'xtagan esse hali avtomatik qayta navbatga qo'yiladi: o'quvchi o'zi qayta yubormaydi (har urinish GPT'ga pul sarflaydi) */
export const awaitsRequeue = (e: { aiError: string | null; updatedAt: Date }) =>
  !!e.aiError && isPaused(e.aiError) && Date.now() - e.updatedAt.getTime() < REQUEUE_WINDOW_MS;

/**
 * Hisob xatosidan keyin bir muddat yangi esselar AI'ga umuman yuborilmaydi: har biri GPT bosqichlariga (o'qish, tahlil)
 * pul sarflab, baribir DeepSeek'da to'xtaydi. Muddat o'tsa navbatdagi esse hisobni o'zi sinab ko'radi; qoldiq tiklansa — darhol ochiladi.
 */
export class PauseGate {
  private until = 0;
  private reason = "";
  constructor(private readonly ms = 10 * 60_000) {}
  trip(e: AiAccountError) {
    this.until = Date.now() + this.ms;
    this.reason = e.message;
  }
  clear() {
    this.until = 0;
  }
  /** Yopiq bo'lsa — AI chaqirilmay, vazifa shu sabab bilan to'xtatiladi */
  check() {
    if (Date.now() < this.until) throw new UnrecoverableError(PAUSE_MARK + this.reason);
  }
}

const alertKey = (provider: Provider, kind: AlertKind) => `ai-alert:${provider}:${kind}`;

/**
 * Egalarga (TEACHER) Telegram xabari. Yuborilgani AppSetting'da belgilanadi: worker qayta ishga tushsa (deploy) ham takrorlanmaydi,
 * unique kalit tufayli bir vaqtda yiqilgan bir nechta esse ham bitta xabar beradi.
 */
export function ownerAlerts(prisma: PrismaClient, send: (chatId: string, text: string) => Promise<unknown>): AiAlerts {
  return {
    async send(provider, kind, text) {
      // Tugagani aytilgan bo'lsa, «oz qoldi» ortiqcha
      if (kind === "low" && (await prisma.appSetting.count({ where: { key: alertKey(provider, "empty") } }))) return false;
      try {
        await prisma.appSetting.create({ data: { key: alertKey(provider, kind), value: { sentAt: new Date().toISOString() } } });
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return false; // allaqachon yuborilgan
        throw e;
      }
      const owners = await prisma.user.findMany({ where: { role: "TEACHER", isBlocked: false, telegramId: { not: null } }, select: { telegramId: true } });
      for (const o of owners) await send(String(o.telegramId), text);
      return true;
    },
    reset: (provider, kinds, olderThanMs = 0) =>
      prisma.appSetting.deleteMany({
        where: { key: { in: kinds.map((k) => alertKey(provider, k)) }, ...(olderThanMs ? { updatedAt: { lt: new Date(Date.now() - olderThanMs) } } : {}) },
      }),
  };
}

/**
 * Worker vazifasining xatosi. Hisob xatosi qayta urinilmaydi (har urinish GPT bosqichlariga pul sarflaydi va baribir yiqiladi),
 * egalarga sababi bilan xabar boradi. Boshqa xatolar o'zgarmaydi: odatdagidek qayta uriniladi.
 */
export function pauseOnAccountError(e: unknown, alerts: AiAlerts, gate?: PauseGate): unknown {
  if (!(e instanceof AiAccountError)) return e;
  gate?.trip(e);
  const text =
    `⚠️ <b>AI esse tekshiruvi to'xtadi</b>\n${esc(accountReason(e))}\n\n` +
    "O'quvchilar esselari chala baholanmaydi: kutib turadi va hisob tiklangach bir soat ichida o'zi qayta tekshiriladi. " +
    "Offline test esselarini keyin «AI'ga yuborish» bilan qayta yuboring.\n\n" +
    `<i>${esc(e.message.slice(0, 200))}</i>`;
  const kind = e.status === 401 || e.status === 403 ? "key" : "empty";
  void alerts.send(e.provider, kind, text).catch((err: Error) => console.error("[essay-ai] ogohlantirish yuborilmadi:", err.message));
  return new UnrecoverableError(PAUSE_MARK + e.message);
}

/** Bot esselari: to'xtaganlari (oxirgi 7 kun) qayta tekshiruvga. Sana o'zgarmaydi: o'quvchining bugungi limitiga kirmaydi */
export async function requeuePaused(prisma: PrismaClient, queue: Queue<AnyEssayAiJob>, limit = REQUEUE_BATCH): Promise<number> {
  const paused = { status: "AI_FAILED" as const, aiError: { startsWith: PAUSE_MARK } };
  const rows = await prisma.essay.findMany({
    where: { ...paused, updatedAt: { gte: new Date(Date.now() - REQUEUE_WINDOW_MS) } },
    select: { id: true },
    orderBy: { updatedAt: "asc" },
    take: limit,
  });
  let n = 0;
  for (const { id } of rows) {
    // O'quvchi shu orada o'zi qayta yuborgan yoki o'chirgan bo'lsa — tegilmaydi
    const { count } = await prisma.essay.updateMany({ where: { id, ...paused }, data: { status: "AI_CHECKING", error: null, aiError: null } });
    if (!count) continue;
    try {
      await queue.add("grade", { essayId: id }, { jobId: `${id}-r${Date.now()}` });
      n++;
    } catch {
      await prisma.essay.updateMany({
        where: { id, status: "AI_CHECKING" },
        data: { status: "AI_FAILED", error: ESSAY_AI_PAUSED, aiError: `${PAUSE_MARK}navbatga qo'yib bo'lmadi` },
      });
    }
  }
  return n;
}

export function balanceText(usd: number, name = "DeepSeek"): string {
  return usd <= 0
    ? `💳 <b>${name} hisobida mablag' tugagan</b> ($${usd.toFixed(2)}). Esse tekshiruvi ishlamaydi: hisobni to'ldiring.`
    : `💳 ${name} hisobida <b>$${usd.toFixed(2)}</b> qoldi. Tugasa esse tekshiruvi to'xtaydi: oldindan to'ldirib qo'ying.`;
}

/** Har soat: $1 qolganda va tugaganda — bittadan ogohlantirish; yetarli bo'lsa — to'xtagan esselar qayta navbatga */
export async function watchEssayAi(opts: {
  apiKey: string | undefined;
  routerKey?: string;
  /** Esse faqat GPT'da: DeepSeek qoldig'i ahamiyatsiz — ogohlantirilmaydi, to'xtagan esselar har soat qayta navbatga */
  gptOnly?: boolean;
  prisma: PrismaClient;
  queue: Queue<AnyEssayAiJob>;
  alerts: AiAlerts;
  gate?: PauseGate;
  balance?: (apiKey: string) => Promise<number | null>;
}): Promise<{ balance: number | null; requeued: number }> {
  if (opts.gptOnly) {
    opts.gate?.clear();
    return { balance: null, requeued: await requeuePaused(opts.prisma, opts.queue) };
  }
  if (!opts.apiKey) return { balance: null, requeued: 0 };
  const balance = await (opts.balance ?? ((key) => reviewerBalance(key, opts.routerKey)))(opts.apiKey).catch(() => null);
  if (balance === null) return { balance, requeued: 0 };
  if (balance > LOW_BALANCE_USD) await opts.alerts.reset("deepseek", ["low", "empty", "key"]);
  else await opts.alerts.send("deepseek", balance <= 0 ? "empty" : "low", balanceText(balance, opts.routerKey ? "DeepSeek va OpenRouter" : undefined));
  if (balance < REQUEUE_MIN_USD) return { balance, requeued: 0 };
  opts.gate?.clear();
  const requeued = await requeuePaused(opts.prisma, opts.queue);
  return { balance, requeued };
}

/**
 * Har soat: OpenAI qoldig'i $1 ga tushganda bitta ogohlantirish. Qoldiq hisoblab topiladi (kiritilgan summa − haqiqiy sarf),
 * shuning uchun «tugadi» deyilmaydi: uni faqat OpenAI'ning o'z xatosi bildiradi (pauseOnAccountError).
 */
export async function watchOpenaiBalance(alerts: AiAlerts, balance: () => Promise<number | null>): Promise<void> {
  const usd = await balance();
  if (usd === null) return;
  if (usd > LOW_BALANCE_USD) await alerts.reset("gpt", ["low"]);
  else
    await alerts.send(
      "gpt",
      "low",
      `💳 OpenAI hisobida taxminan <b>$${usd.toFixed(2)}</b> qoldi. Tugasa esse tekshiruvi to'xtaydi: oldindan to'ldirib qo'ying.\n\n` +
        "To'ldirgach, yangi qoldiqni <b>Hisob-kitob → AI hisoblari</b>da kiriting.",
    );
}
