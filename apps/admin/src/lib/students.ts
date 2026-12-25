import { byName, studentFlags, type AdminUserRow, type NewcomerRow, type RosterRow, placeLabel, type StudentFlag } from "@onatili/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { api } from "./api";
import { can } from "./session";

/** Oʻquvchi qabul qilinsa, birlashsa yoki oʻchsa: uni koʻrsatadigan hamma roʻyxat va menyudagi son yangilanadi */
const KEYS = ["roster", "users", "newcomers", "duplicates", "groups", "dashboard", "admin-today", "student"];
export function useRefreshStudents() {
  const qc = useQueryClient();
  return useCallback(() => {
    for (const k of KEYS) void qc.invalidateQueries({ queryKey: [k] });
  }, [qc]);
}

/** Tanlovdagi sonlar. Kalit "roster" bilan boshlanadi: roʻyxat yangilansa, sonlar ham yangilanadi */
export const useStudentViews = () => useQuery({ queryKey: ["roster", "views"], queryFn: api.studentViews });

export const useNewcomers = (view: "active" | "old" | "archive" = "active", enabled = true) =>
  useQuery({ queryKey: ["newcomers", view], queryFn: () => api.newcomers(view), refetchInterval: 30_000, enabled });
export const useParentRequests = () =>
  useQuery({ queryKey: ["parent-links", "PENDING"], queryFn: () => api.parentLinks("PENDING"), refetchInterval: 30_000, enabled: can("PARENTS") });
export const useDuplicates = () => useQuery({ queryKey: ["duplicates"], queryFn: api.duplicates, refetchInterval: 60_000, enabled: can("STUDENT_ACCESS") });

/** Roʻyxatdagi bir kishi: oʻquvchi yoki ota-ona */
export interface Person {
  key: string;
  name: string;
  /** Guruhi yoki holati; ota-onada farzandi */
  place: string;
  phone: string | null;
  flags: StudentFlag[];
  studentId: string | null;
  parent: AdminUserRow | null;
}

const ofStudent = (r: RosterRow): Person => ({
  key: r.userId,
  name: r.name,
  place: placeLabel(r),
  phone: r.phone,
  flags: studentFlags(r),
  studentId: r.studentId,
  parent: null,
});
const ofParent = (u: AdminUserRow): Person => ({
  key: u.userId,
  name: u.name,
  place: u.children.length ? `Ota-ona, farzandi ${u.children.join(", ")}` : "Ota-ona",
  phone: u.phone,
  flags: u.blocked ? ["BLOCKED"] : [],
  studentId: null,
  parent: u,
});

/** Harf yozilganda roʻyxat miltillamasin: yangisi kelguncha oldingisi turadi */
const keep = <T>(prev: T | undefined) => prev;

/** Qidiruvda tanlovdan qatʼi nazar hamma oʻquvchi va ota-ona; aks holda faqat tanlangani. Alifbo tartibida */
export function usePeople(view: string, q: string) {
  const search = q.length > 0;
  const rosterView = search ? "" : view;
  const withStudents = search || view !== "parents";
  const withParents = search || view === "parents" || view === "bot";
  const students = useQuery({ queryKey: ["roster", rosterView, q], queryFn: () => api.roster(rosterView, q), enabled: withStudents, placeholderData: keep });
  const parents = useQuery({ queryKey: ["users", "PARENT", q], queryFn: () => api.users(q, "PARENT"), enabled: withParents, placeholderData: keep });
  const active = [...(withStudents ? [students] : []), ...(withParents ? [parents] : [])];
  const people = [...(withStudents ? (students.data ?? []).map(ofStudent) : []), ...(withParents ? (parents.data ?? []).map(ofParent) : [])].sort(byName);
  return {
    people,
    isPending: active.some((x) => x.isPending),
    error: active.find((x) => x.isError && !x.data)?.error ?? null,
    refetch: () => void Promise.all(active.map((x) => x.refetch())),
  };
}

export type ReviewTab = "new" | "parents" | "old" | "archive" | "dups";
export const REVIEW_VIEW = { new: "active", old: "old", archive: "archive" } as const;
export type NewcomerFilter = { age: string; essay: "all" | "yes" | "no"; dupOnly: boolean };
export const NO_FILTER: NewcomerFilter = { age: "all", essay: "all", dupOnly: false };
export const AGES = [
  { id: "all", label: "Hamma vaqt", days: 0 },
  { id: "7", label: "7 kun ichida", days: 7 },
  { id: "30", label: "30 kun ichida", days: 30 },
  { id: "90", label: "90 kun ichida", days: 90 },
  { id: "older", label: "90 kundan eski", days: -90 },
] as const;

/** Vaqt (oxirgi faollik), esse va takroriylar boʻyicha */
export function filterNewcomers(rows: NewcomerRow[], f: NewcomerFilter) {
  const limit = (AGES.find((a) => a.id === f.age)?.days ?? 0) * 86_400_000;
  const now = Date.now();
  return rows.filter((r) => {
    const seen = now - new Date(r.lastSeenAt).getTime();
    if (limit > 0 && seen > limit) return false;
    if (limit < 0 && seen <= -limit) return false;
    if (f.essay !== "all" && r.activity.essays > 0 !== (f.essay === "yes")) return false;
    return !f.dupOnly || r.duplicateOf.length > 0;
  });
}
