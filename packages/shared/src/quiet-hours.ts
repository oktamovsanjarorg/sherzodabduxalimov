import { addDays, tashkentToday } from "./period";

/** Tinch soat (Toshkent): kechqurun 21:00 dan ertalab 08:00 gacha. Faqat taklif: ustoz xohlasa baribir hozir yuboradi */
export const QUIET_FROM_HOUR = 21;
export const QUIET_TO_HOUR = 8;

/** Hozir tinch soat boʻlsa, eng yaqin ertalabki 08:00; kunduzi null */
export function quietUntil(now: number = Date.now()): Date | null {
  const hour = new Date(now + 5 * 3600_000).getUTCHours();
  if (hour >= QUIET_TO_HOUR && hour < QUIET_FROM_HOUR) return null;
  const today = tashkentToday(now);
  const day = hour >= QUIET_FROM_HOUR ? addDays(today, 1) : today;
  return new Date(`${day}T${String(QUIET_TO_HOUR).padStart(2, "0")}:00:00+05:00`);
}
