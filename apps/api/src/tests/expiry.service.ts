import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { AttemptsService } from "./attempts.service";

const EVERY_MS = 60_000;

/** Har daqiqada: muddati o'tgan urinishlarni yakunlaydi. Takror ishlasa zarar yo'q (faqat IN_PROGRESS yangilanadi) */
@Injectable()
export class AttemptExpiryService implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private busy = false;

  constructor(private readonly attempts: AttemptsService) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.run(), EVERY_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  private async run() {
    if (this.busy) return;
    this.busy = true;
    try {
      const n = await this.attempts.expireOverdue();
      if (n) console.log(`[attempts] muddati oʻtgan urinishlar yakunlandi: ${n} ta`);
    } catch (e) {
      console.error("[attempts] muddati oʻtganlarni tekshirib boʻlmadi:", (e as Error).message);
    } finally {
      this.busy = false;
    }
  }
}
