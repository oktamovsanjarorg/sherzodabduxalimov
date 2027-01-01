import type { ChatReceiptStatus, ChatReceiptView, ReceiptLine } from "@onatili/shared";
import { ApiError, json, request } from "./api";
import { loadSession } from "./session";

const act = (id: string, what: "undo" | "dismiss" | "restore") => request<{ ok: true }>(`/admin/chat-receipts/${id}/${what}`, json("POST"));

/** Botga yuborilgan cheklar (ota-ona yoki oʻquvchi rasm qilib yuborgan) */
export const receiptApi = {
  list: (status: ChatReceiptStatus) => request<ChatReceiptView[]>(`/admin/chat-receipts?status=${status}`),
  accept: (id: string, lines: ReceiptLine[]) => request<{ ok: true; already: boolean }>(`/admin/chat-receipts/${id}/accept`, json("POST", { lines })),
  undo: (id: string) => act(id, "undo"),
  dismiss: (id: string) => act(id, "dismiss"),
  restore: (id: string) => act(id, "restore"),
  /** Avtorizatsiya sarlavhasi kerak, shuning uchun blob */
  image: async (id: string, n = 0) => {
    const res = await fetch(`/api/admin/chat-receipts/${id}/image?n=${n}`, { headers: { Authorization: `Bearer ${loadSession()?.token ?? ""}` } });
    if (!res.ok) throw new ApiError(res.status, "Chekni yuklab boʻlmadi");
    return URL.createObjectURL(await res.blob());
  },
};
