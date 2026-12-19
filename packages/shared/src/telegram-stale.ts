/**
 * Telegram "xabar allaqachon o'zgargan yoki o'chirilgan" xatolari: xato emas.
 * Masalan, ikki ustoz bir kartani bosganda birinchisi kartani o'chiradi, ikkinchisining tahriri shunga urilib qoladi.
 */
const STALE = /message is not modified|message to edit not found|message to delete not found|message can't be edited|MESSAGE_ID_INVALID/i;

export function isStaleMessageError(e: unknown): boolean {
  if (typeof e !== "object" || e === null) return false;
  const d = (e as { description?: unknown; message?: unknown }).description ?? (e as { message?: unknown }).message;
  return typeof d === "string" && STALE.test(d);
}
