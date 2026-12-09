import { DEFAULT_PRICES, financeSettingsInput, type FinanceSettings, type ModelPrice } from "@onatili/shared";
import type { PrismaClient } from "@onatili/db";
import type { PrismaService } from "../prisma/prisma.service";
import { cbuUsdRate } from "./usd-rate";

const KEY = "finance";

export async function loadFinanceSettings(prisma: PrismaClient): Promise<FinanceSettings> {
  const row = await prisma.appSetting.findUnique({ where: { key: KEY } });
  const r = financeSettingsInput.safeParse(row?.value ?? {});
  return r.success ? r.data : {};
}

/** Saqlangan narxlar boshlang'ichlar ustiga */
export const pricesOf = (s: FinanceSettings): Record<string, ModelPrice> => ({ ...DEFAULT_PRICES, ...s.prices });

export async function saveFinanceSettings(prisma: PrismaService, patch: FinanceSettings) {
  const cur = await loadFinanceSettings(prisma);
  const next: FinanceSettings = {
    ...cur,
    ...(patch.prices ? { prices: { ...cur.prices, ...patch.prices } } : {}),
    ...(patch.usdRate !== undefined ? { usdRate: patch.usdRate } : {}),
    ...(patch.balances ? { balances: { ...cur.balances, ...patch.balances } } : {}),
  };
  const value = JSON.parse(JSON.stringify(next)) as object;
  await prisma.appSetting.upsert({ where: { key: KEY }, create: { key: KEY, value }, update: { value } });
  return next;
}

/** Dollar kursi: ustoz qo'lda kiritgan bo'lsa shu, aks holda Markaziy bank */
export async function usdRate(s: FinanceSettings): Promise<{ rate: number | null; source: "manual" | "cbu" | null }> {
  if (s.usdRate) return { rate: s.usdRate, source: "manual" };
  const rate = await cbuUsdRate();
  return { rate, source: rate ? "cbu" : null };
}
