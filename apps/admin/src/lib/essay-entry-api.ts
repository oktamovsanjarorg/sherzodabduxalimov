import type { EssayEntryDraft, EssayEntryInput, EssayEntryStudent } from "@onatili/shared";
import { json, request } from "./api";
import { compressImage } from "./image";

const base = "/admin/essay-entry";

/** O'quvchining essesini offline testsiz kiritish: varoq rasmlari yoki matn → «AI tekshirsin» */
export const entryApi = {
  students: (q: string) => request<EssayEntryStudent[]>(`${base}/students?q=${encodeURIComponent(q)}`),
  create: (d: EssayEntryInput) => request<EssayEntryDraft>(base, json("POST", d)),
  /** Telefondagi katta rasm siqiladi (uzun tomoni 2400px: qo'lyozma o'qilishi uchun yetarli aniq) */
  addPage: async (id: string, file: File) => {
    const body = await compressImage(file, 2400, 0.9);
    return request<EssayEntryDraft>(`${base}/${id}/pages`, { method: "POST", body, headers: { "Content-Type": "image/jpeg" } });
  },
  check: (id: string) => request<EssayEntryDraft>(`${base}/${id}/check`, json("POST")),
  remove: (id: string) => request<{ ok: true }>(`${base}/${id}`, { method: "DELETE" }),
};
