import { Queue } from "bullmq";
import { redisConnection } from "../media/queue";

export const ESSAY_AI_QUEUE = "essay-ai";
/** Bot orqali yuborilgan esse */
export interface EssayAiJob {
  essayId: string;
}
/** Offline test essesi (ustoz suratga olgan qog'oz varoq). Shu navbatda: AI xarajati va parallellik bitta joyda nazorat qilinadi */
export interface OfflineEssayAiJob {
  externalEssayId: string;
  /** Varoq yuklangach o'zi qo'yilgan (kechiktirilgan) vazifa: ishga tushganda esse hali kutayotgan bo'lsagina tekshiriladi */
  auto?: boolean;
}
export type AnyEssayAiJob = EssayAiJob | OfflineEssayAiJob;

/** Navbatga qo'yuvchilar (API servislari va worker) bir xil urinish sozlamasi bilan */
export function createEssayAiQueue(redisUrl: string, prefix: string) {
  return new Queue<AnyEssayAiJob>(ESSAY_AI_QUEUE, {
    prefix,
    connection: redisConnection(redisUrl),
    defaultJobOptions: { attempts: 3, backoff: { type: "exponential", delay: 10_000 }, removeOnComplete: 500, removeOnFail: 500 },
  });
}
