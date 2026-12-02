/**
 * Hisob darajasidagi xato: mablag' tugagan (402, OpenAI'da 429 insufficient_quota), kalit yaroqsiz (401) yoki ruxsat yo'q (403).
 * Bunday xatoda qayta urinish odam aralashmaguncha foyda bermaydi, natijani chala saqlash ham mumkin emas:
 * esse to'xtatiladi, egalarga xabar boradi (essays/ai-pause.ts).
 */
export class AiAccountError extends Error {
  constructor(
    readonly provider: "deepseek" | "gpt",
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "AiAccountError";
  }
}

export const isAccountFailure = (status: number, code?: string | null) => status === 401 || status === 402 || status === 403 || code === "insufficient_quota";

const NAMES = { deepseek: "DeepSeek", gpt: "OpenAI" } as const;

/** Egaga boradigan sabab: nima bo'ldi va nima qilish kerak */
export function accountReason(e: AiAccountError): string {
  const name = NAMES[e.provider];
  if (e.status === 402 || e.message.includes("insufficient_quota") || e.status === 429) return `${name} hisobida mablag' tugagan. Hisobni to'ldiring.`;
  if (e.status === 401) return `${name} API kaliti yaroqsiz. Serverdagi .env dagi kalitni tekshiring.`;
  return `${name} so'rovni rad etdi (${e.status}). Hisob holatini tekshiring.`;
}
