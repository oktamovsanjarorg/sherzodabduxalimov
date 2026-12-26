import type { AnnounceAudience, AnnounceDetail, AnnounceInput, AnnouncePreview, AnnounceRow } from "@onatili/shared";
import { useQuery } from "@tanstack/react-query";
import { loadSession } from "./session";
import { ApiError, json, request } from "./api";

/** E'lonlar (ommaviy xabarlar) API'si */
export const announceApi = {
  list: () => request<AnnounceRow[]>("/admin/announcements"),
  get: (id: string) => request<AnnounceDetail>(`/admin/announcements/${id}`),
  preview: (audience: AnnounceAudience) => request<AnnouncePreview>("/admin/announcements/preview", json("POST", { audience })),
  create: (d: AnnounceInput) => request<AnnounceDetail>("/admin/announcements", json("POST", d)),
  update: (id: string, d: AnnounceInput) => request<AnnounceDetail>(`/admin/announcements/${id}`, json("PATCH", d)),
  remove: (id: string) => request(`/admin/announcements/${id}`, json("DELETE")),
  send: (id: string, scheduledAt: string | null) => request<AnnounceDetail>(`/admin/announcements/${id}/send`, json("POST", { scheduledAt })),
  cancel: (id: string) => request<AnnounceDetail>(`/admin/announcements/${id}/cancel`, json("POST")),
  retry: (id: string) => request<{ queued: number }>(`/admin/announcements/${id}/retry`, json("POST")),
  recall: (id: string) => request<{ queued: number }>(`/admin/announcements/${id}/recall`, json("POST")),
  duplicate: (id: string) => request<AnnounceDetail>(`/admin/announcements/${id}/duplicate`, json("POST")),
  test: (d: AnnounceInput) => request<{ ok: true }>("/admin/announcements/test", json("POST", d)),
  uploadPhoto: (file: File) =>
    request<{ fileId: string }>("/admin/announcements/photo", {
      method: "POST",
      body: file,
      headers: { "Content-Type": file.type },
    }),
  /** Rasm Authorization bilan olinadi (img src sarlavha yubora olmaydi) */
  photoUrl: async (fileId: string) => {
    const res = await fetch(`/api/admin/announcements/photo/${encodeURIComponent(fileId)}`, {
      headers: { Authorization: `Bearer ${loadSession()?.token ?? ""}` },
    });
    if (!res.ok) throw new ApiError(res.status, "Rasm topilmadi");
    return URL.createObjectURL(await res.blob());
  },
};

/** Yuborilayotgan (navbatda yoki vaqti hozir) eʼlon bormi: natijasi oʻzi yangilanib tursin */
export const isLeaving = (a: AnnounceRow) =>
  a.stats.pending > 0 || (a.status === "SCHEDULED" && !!a.scheduledAt && Date.parse(a.scheduledAt) < Date.now() + 30_000);

/** Hamma eʼlonlar: kanal, roʻyxatdagi qadalgan qator va «Yana» bitta soʻrovdan */
export const useAnnouncements = () =>
  useQuery({
    queryKey: ["announcements"],
    queryFn: announceApi.list,
    refetchInterval: (q) => (q.state.data?.some(isLeaving) ? 3000 : 60_000),
  });

/** Eʼlondagi rasm (Authorization bilan olinadi) */
export const useAnnouncePhoto = (fileId: string | null, enabled = true) =>
  useQuery({
    queryKey: ["announce-photo", fileId],
    queryFn: () => announceApi.photoUrl(fileId ?? ""),
    enabled: enabled && !!fileId,
    staleTime: Infinity,
    gcTime: Infinity,
    retry: 1,
  }).data ?? null;
