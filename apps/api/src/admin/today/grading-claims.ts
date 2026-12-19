import { Inject, Injectable, OnModuleDestroy } from "@nestjs/common";
import type { GradingClaim } from "@onatili/shared";
import Redis from "ioredis";
import { ENV, type Env } from "../../config/env";
import { redisConnection } from "../../media/queue";
import { PrismaService } from "../../prisma/prisma.service";

/** Ochilgan ish shuncha soniya boshqalarga «… ochgan» bo'lib ko'rinadi, keyin o'zi bo'shaydi (F-06) */
export const CLAIM_TTL_SEC = 600;
/** Kalit: «tur:id» (essay, test, mock: GradingItem.kind bilan bir xil) */
export const CLAIM_KEY = /^(essay|test|mock):[\w:-]{1,90}$/;

/**
 * Baholashda band qilish: Redis'da muddatli belgi, migratsiyasiz. Qulf emas, ogohlantirish:
 * band ishni baribir ochish mumkin (Redis ishlamasa ham baholash to'xtamaydi).
 */
@Injectable()
export class GradingClaims implements OnModuleDestroy {
  private readonly redis: Redis;
  private readonly prefix: string;
  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) env: Env,
  ) {
    this.redis = new Redis({ ...redisConnection(env.REDIS_URL), lazyConnect: false, maxRetriesPerRequest: 1 });
    // Ulanish xatosi jarayonni yiqitmasin
    this.redis.on("error", () => undefined);
    this.prefix = `${env.QUEUE_PREFIX}:grading-claim:`;
  }
  async onModuleDestroy() {
    this.redis.disconnect();
  }

  private async nameOf(userId: string | null): Promise<string | null> {
    if (!userId) return null;
    const u = await this.prisma.user.findUnique({ where: { id: userId }, select: { firstName: true, lastName: true } });
    return u ? [u.firstName, u.lastName].filter(Boolean).join(" ") : null;
  }

  /** Ishni band qiladi (yoki o'zinikini uzaytiradi). Boshqa xodim band qilgan bo'lsa ok=false va uning ismi */
  async claim(userId: string, key: string): Promise<GradingClaim> {
    try {
      const k = this.prefix + key;
      if (await this.redis.set(k, userId, "EX", CLAIM_TTL_SEC, "NX")) return { ok: true, by: null };
      const holder = await this.redis.get(k);
      if (!holder || holder === userId) {
        await this.redis.set(k, userId, "EX", CLAIM_TTL_SEC);
        return { ok: true, by: null };
      }
      return { ok: false, by: await this.nameOf(holder) };
    } catch {
      return { ok: true, by: null };
    }
  }

  /** Faqat o'zi band qilganini bo'shatadi */
  async release(userId: string, key: string): Promise<void> {
    try {
      const k = this.prefix + key;
      if ((await this.redis.get(k)) === userId) await this.redis.del(k);
    } catch {
      // Redis yo'q: muddat bilan o'zi bo'shaydi
    }
  }

  /** Ro'yxat uchun: kalit -> boshqa xodim ismi (o'zi band qilgani yoki bo'shi ko'rsatilmaydi) */
  async holders(userId: string, keys: string[]): Promise<Record<string, string>> {
    if (!keys.length) return {};
    try {
      const vals = await this.redis.mget(keys.map((k) => this.prefix + k));
      const names = new Map<string, string | null>();
      const out: Record<string, string> = {};
      for (const [i, v] of vals.entries()) {
        const key = keys[i];
        if (!v || v === userId || !key) continue;
        if (!names.has(v)) names.set(v, await this.nameOf(v));
        const n = names.get(v);
        if (n) out[key] = n;
      }
      return out;
    } catch {
      return {};
    }
  }
}
