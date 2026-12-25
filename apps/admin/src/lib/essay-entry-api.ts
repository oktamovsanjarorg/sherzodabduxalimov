import type {
  EssayBatchCheckResult,
  EssayBatchPublishResult,
  EssayBatchDetail,
  EssayBatchGroup,
  EssayBatchInput,
  EssayBatchSummary,
  EssayEntryDraft,
  EssayEntryInput,
  EssayEntryStudent,
} from "@onatili/shared";
import { json, request } from "./api";
import { compressImage } from "@onatili/ui/image";

const base = "/admin/essay-entry";
const batches = "/admin/essay-batches";
/** Telefondagi katta rasm siqiladi (uzun tomoni 2400px: qo'lyozma o'qilishi uchun yetarli aniq) */
const jpeg = async (file: File): Promise<RequestInit> => ({
  method: "POST",
  body: await compressImage(file, 2400, 0.9),
  headers: { "Content-Type": "image/jpeg" },
});

/** O'quvchining qog'ozdagi essesini offline testsiz kiritish: varaq rasmlari → AI yoki ustoz bahosi */
export const entryApi = {
  students: (q: string) => request<EssayEntryStudent[]>(`${base}/students?q=${encodeURIComponent(q)}`),
  create: (d: EssayEntryInput) => request<EssayEntryDraft>(base, json("POST", d)),
  addPage: async (id: string, file: File) => request<EssayEntryDraft>(`${base}/${id}/pages`, await jpeg(file)),
  removePage: (id: string, n: number) => request<EssayEntryDraft>(`${base}/${id}/pages/${n}`, { method: "DELETE" }),
  check: (id: string) => request<EssayEntryDraft>(`${base}/${id}/check`, json("POST")),
  remove: (id: string) => request<{ ok: true; trashed: boolean }>(`${base}/${id}`, { method: "DELETE" }),
};

/** Guruh essesi: guruhga bitta mavzu, har o'quvchining varaqlari */
export const batchApi = {
  groups: () => request<EssayBatchGroup[]>(`${batches}/groups`),
  list: () => request<EssayBatchSummary[]>(batches),
  create: (d: EssayBatchInput) => request<{ id: string }>(batches, json("POST", d)),
  detail: (id: string) => request<EssayBatchDetail>(`${batches}/${id}`),
  setPrompt: (id: string, prompt: string) => request<{ ok: true }>(`${batches}/${id}/prompt`, json("PUT", { prompt })),
  addPage: async (id: string, userId: string, file: File) => request<EssayEntryDraft>(`${batches}/${id}/students/${userId}/pages`, await jpeg(file)),
  check: (id: string) => request<EssayBatchCheckResult>(`${batches}/${id}/check`, json("POST")),
  publish: (id: string) => request<EssayBatchPublishResult>(`${batches}/${id}/publish`, json("POST")),
  remove: (id: string) => request<{ ok: true }>(`${batches}/${id}`, { method: "DELETE" }),
};
