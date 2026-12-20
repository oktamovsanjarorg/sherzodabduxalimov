import type { GradingClaim, GradingItem, GradingPace, GradingQueue } from "@onatili/shared";
import { json, request } from "./api";

/** Ish turi: essay (erkin va guruh essesi), test (qog'oz sinov yozma ishi), mock (ilovadagi sinov essesi) */
export type GradeKind = GradingItem["kind"];
export const GRADE_KINDS: readonly GradeKind[] = ["essay", "test", "mock"];

export const gradingApi = {
  queue: () => request<GradingQueue>("/admin/grading-queue"),
  items: () => request<GradingItem[]>("/admin/grading/items"),
  pace: () => request<GradingPace>("/admin/grading/pace"),
  claim: (key: string) => request<GradingClaim>("/admin/grading/claim", json("POST", { key })),
  release: (key: string) => request<{ ok: true }>("/admin/grading/release", json("POST", { key })),
  holders: (keys: string[]) => request<Record<string, string>>("/admin/grading/claims", json("POST", { keys })),
};

export const claimKey = (kind: GradeKind, id: string) => `${kind}:${id}`;

/** Baholashdan keyin yangilanadigan ro'yxatlar */
export const GRADING_KEYS = [
  "grading-queue",
  "grading-items",
  "grading-pace",
  "admin-today",
  "dashboard",
  "hw-essays",
  "essays",
  "essay-log",
  "essay-batch",
  "offline-essays",
] as const;
