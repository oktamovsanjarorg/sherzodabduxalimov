import type { ChatPerson, ChatThread, ChatThreadRow } from "@onatili/shared";
import { loadSession } from "./session";
import { ApiError, json, request } from "./api";

/** Yozishma (ota-ona va o'quvchilar bilan) API'si */
export const chatApi = {
  threads: (q = "", waiting = false) =>
    request<ChatThreadRow[]>(`/admin/chat?${new URLSearchParams({ ...(q.trim() ? { q: q.trim() } : {}), ...(waiting ? { filter: "waiting" } : {}) })}`),
  people: (q: string) => request<ChatPerson[]>(`/admin/chat/people?q=${encodeURIComponent(q.trim())}`),
  thread: (userId: string) => request<ChatThread>(`/admin/chat/${userId}`),
  reply: (userId: string, text: string) => request<ChatThread>(`/admin/chat/${userId}/reply`, json("POST", { text })),
  handled: (userId: string) => request<{ ok: true }>(`/admin/chat/${userId}/handled`, json("POST")),
  /** Rasm/ovoz Authorization bilan olinadi (img/audio src sarlavha yubora olmaydi) */
  media: async (id: string) => {
    const res = await fetch(`/api/admin/chat/media/${id}`, { headers: { Authorization: `Bearer ${loadSession()?.token ?? ""}` } });
    if (!res.ok) throw new ApiError(res.status, "Faylni olib bo'lmadi");
    return URL.createObjectURL(await res.blob());
  },
};
