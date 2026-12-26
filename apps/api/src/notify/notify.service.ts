import { Inject, Injectable, OnModuleDestroy } from "@nestjs/common";
import { Queue } from "bullmq";
import { ENV, type Env } from "../config/env";
import { redisConnection } from "../media/queue";
import type { ButtonStyle, TgExtra } from "./telegram";

export const NOTIFY_QUEUE = "telegram-notify";
/** Xabar ostidagi tugmalar: bosilganda bot data'ni API'ga yuboradi (Telegram chegarasi: 64 bayt) */
export type Keyboard = { text: string; data: string; style?: ButtonStyle }[][];

export interface NotifyJob {
  chatId: string; // Telegram user id
  text: string; // HTML
  /** Xabar yuborilgach DB'da belgilash uchun (masalan, davomat yozuvi) */
  attendanceId?: string;
  /** Xabar ostidagi Mini App tugmasi */
  button?: { text: string; webAppUrl: string };
  keyboard?: Keyboard;
  /** Rasm, havola tugmasi, ovozsiz yuborish (e'lonlar) */
  extra?: TgExtra;
  /** E'lon oluvchisi: natija (yuborildi/blok/xato) shu yozuvga yoziladi */
  recipientId?: string;
  /** "delete" ishi: shu xabarni Telegram'dan o'chirish */
  deleteMessageId?: number;
  /** "edit" ishi: shu xabarni text / extra.rich bilan almashtirish, tugmalarsiz */
  editMessageId?: number;
  /** Ustozga hal qilinadigan karta: yuborilgach xabar id'si StaffNotice'ga yoziladi */
  notice?: { kind: "st" | "pl" | "pay" | "msg"; refId: string };
  /** Yozishmada allaqachon saqlangan (ustoz javobi): worker uni «bot xabari» sifatida qayta yozmaydi */
  chatLogged?: boolean;
  /** Hujjat (Excel va h.k.): worker uni sendDocument bilan yuboradi, text — izoh. Fayl base64 */
  document?: { name: string; base64: string };
  /** «Qaytarish» muddati tugaguncha kutadigan xabar: shu kalit bilan bekor qilinadi (release) */
  hold?: string;
}

/** Pul yozilgach «Qaytarish» mumkin bo'lgan vaqt (panelda 1 daqiqa). Xabar shundan keyin ketadi: adashib bosilganini hech kim bilmaydi */
export const HOLD_MS = 65_000;

/** Telegram Bot API: hujjat 50 MB gacha. Navbat (Redis) xotirasi uchun bizda qattiqroq chegara */
export const TG_DOC_MAX = 50 * 1024 * 1024;
export const QUEUE_DOC_MAX = 20 * 1024 * 1024;

export function createNotifyQueue(redisUrl: string, prefix: string) {
  return new Queue<NotifyJob>(NOTIFY_QUEUE, {
    prefix,
    connection: redisConnection(redisUrl),
    // Telegram ba'zan bir necha daqiqa 502/timeout beradi: ~30 daqiqa davomida qayta urinamiz (15s, 30s, ... 16 daqiqa)
    defaultJobOptions: { attempts: 8, backoff: { type: "exponential", delay: 15_000 }, removeOnComplete: 1000, removeOnFail: 1000 },
  });
}

/** Telegram xabarlarini navbatga qo'yadi. Ularni worker yuboradi (rate limit bilan). */
@Injectable()
export class NotifyService implements OnModuleDestroy {
  private readonly queue;
  private readonly appUrl: string | undefined;
  constructor(@Inject(ENV) env: Env) {
    this.queue = createNotifyQueue(env.REDIS_URL, env.QUEUE_PREFIX);
    this.appUrl = env.MINIAPP_URL?.replace(/\/$/, "");
  }
  async onModuleDestroy() {
    await this.queue.close();
  }
  /** Ko'p ishni birdaniga navbatga qo'yish (e'lonlar, xabarlarni o'chirish) */
  addBulk(jobs: { name: string; data: NotifyJob }[]) {
    return this.queue.addBulk(jobs);
  }
  /** chatId null: o'quvchi hali botga kirmagan (ustoz qo'lda kiritgan), xabar yuborilmaydi */
  async send(chatId: bigint | string | null, text: string, attendanceId?: string) {
    if (chatId === null) return null;
    return this.queue.add("send", { chatId: String(chatId), text, attendanceId });
  }
  /** Pul haqidagi xabar: darrov emas, HOLD_MS dan keyin. path berilsa ostida ilova tugmasi */
  async sendHeld(hold: string, chatId: bigint | string | null, text: string, open?: { path: string; label: string }) {
    if (chatId === null) return null;
    const button = open && this.appUrl ? { text: open.label, webAppUrl: `${this.appUrl}${open.path}` } : undefined;
    return this.queue.add("send", { chatId: String(chatId), text, button, hold }, { delay: HOLD_MS });
  }
  /** Pul qaytarildi: hali ketmagan xabarlari olib tashlanadi. false: xabar allaqachon yuborilgan (yoki bo'lmagan) */
  async release(hold: string): Promise<boolean> {
    const mine = (await this.queue.getDelayed()).filter((j) => j?.data.hold === hold);
    const gone = await Promise.all(
      mine.map((j) =>
        j.remove().then(
          () => true,
          () => false, // shu zahoti yuborilyapti
        ),
      ),
    );
    return gone.some(Boolean);
  }
  /** O'quvchiga xabar va ostida ilovaning kerakli sahifasini ochadigan tugma (MINIAPP_URL bo'lmasa tugmasiz) */
  async sendApp(chatId: bigint | string | null, text: string, path: string, label = "Ilovada koʻrish") {
    return this.sendWithButton(chatId, text, this.appUrl ? { text: label, webAppUrl: `${this.appUrl}${path}` } : undefined);
  }
  /** rich: xodimlar uchun rich message (html); text esa zaxira (Telegram rich'ni rad etsa yoki TELEGRAM_RICH=0) */
  async sendKeyboard(chatId: bigint | string | null, text: string, keyboard?: Keyboard, rich?: string, notice?: NotifyJob["notice"]) {
    if (chatId === null) return null;
    return this.queue.add("send", { chatId: String(chatId), text, keyboard, ...(rich ? { extra: { rich } } : {}), ...(notice ? { notice } : {}) });
  }
  /** Yozishma: matn yoki (copy bo'lsa) boshqa chatdagi media nusxasi; notice bo'lsa karta id'si saqlanadi */
  async sendChat(chatId: bigint | string | null, text: string, extra: TgExtra = {}, notice?: NotifyJob["notice"], chatLogged = false) {
    if (chatId === null) return null;
    return this.queue.add("send", { chatId: String(chatId), text, extra, ...(notice ? { notice } : {}), ...(chatLogged ? { chatLogged } : {}) });
  }
  /**
   * Faylni chatga hujjat qilib yuborish (fon ishi). jobId bir xil bo'lsa ikki marta yuborilmaydi.
   * Katta fayl yoki chat yo'q bo'lsa jim o'tkazib yuboriladi; yuborish navbatga qo'yilgan bo'lsa true.
   */
  async sendDocument(chatId: bigint | string | null, file: Buffer, name: string, caption: string, jobId: string) {
    if (chatId === null || file.length > Math.min(TG_DOC_MAX, QUEUE_DOC_MAX)) return false;
    await this.queue.add("send", { chatId: String(chatId), text: caption, document: { name, base64: file.toString("base64") } }, { jobId, removeOnFail: true });
    return true;
  }
  async sendWithButton(chatId: bigint | string | null, text: string, button?: NotifyJob["button"]) {
    if (chatId === null) return null;
    return this.queue.add("send", { chatId: String(chatId), text, button });
  }
}
