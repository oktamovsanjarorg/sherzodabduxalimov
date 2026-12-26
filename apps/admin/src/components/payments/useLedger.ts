import { byUrgency, ledgerBucket, onePerStudent, type LedgerBucket, type OfflineLedger, type OfflineLedgerRow } from "@onatili/shared";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { api } from "../../lib/api";

export const ALL_GROUPS = "ALL";
export type LedgerItem = OfflineLedgerRow & { groupName: string; groupFeeUzs: number | null; bucket: LedgerBucket };

function merge(list: OfflineLedger[]) {
  const items: LedgerItem[] = list.flatMap((l) =>
    l.rows.map((r) => ({ ...r, groupName: l.group.name, groupFeeUzs: l.group.monthlyFeeUzs, bucket: ledgerBucket(r) })),
  );
  const rows = onePerStudent(items).sort(byUrgency);
  return { rows };
}

/** Bitta yoki hamma faol guruhning oylik to'lovlari bitta ro'yxatda; arxivdagilar alohida (ular guruhda emas) */
export function useLedger(groupId: string, month: string) {
  const groups = useQuery({ queryKey: ["groups"], queryFn: api.groups });
  const active = groups.data?.filter((g) => g.isActive) ?? [];
  const all = groupId === ALL_GROUPS;
  const ids = all ? active.map((g) => g.id) : [groupId];
  const ledgers = useQueries({
    queries: ids.map((id) => ({ queryKey: ["offline-ledger", id, month], queryFn: () => api.offlineLedger(id, month), enabled: !!id })),
  });
  const finished = useQuery({ queryKey: ["finished-students"], queryFn: api.finishedStudents });
  const data = ledgers.flatMap((q) => (q.data ? [q.data] : []));
  return {
    groupsPending: groups.isPending,
    active,
    /** Faqat ko'rsatadigan ma'lumot bo'lmasa: fondagi yangilash uzilsa, ochiq oyna va ro'yxat yo'qolmasin */
    error: (groups.data ? null : groups.error) ?? ledgers.find((q) => q.error && !q.data)?.error ?? null,
    ledger: ledgers.length > 0 && data.length === ledgers.length ? merge(data) : null,
    /** Bitta guruh tanlanganda: narxi va oxirgi eslatma vaqti */
    single: all ? null : (data[0] ?? null),
    finished: (finished.data ?? []).filter((f) => all || f.groupId === groupId),
  };
}

/** To'lov, va'da yoki «Ketgan»dan keyin: shu ma'lumot ko'rinadigan hamma joy yangilanadi */
export function useLedgerRefresh() {
  const qc = useQueryClient();
  return useCallback(() => {
    for (const key of [
      "offline-ledger",
      "month-income",
      "stats",
      "finished-students",
      "follow-ups",
      "payment-insights",
      "admin-today",
      "groups",
      "roster",
      "attendance",
      "student",
    ])
      void qc.invalidateQueries({ queryKey: [key] });
  }, [qc]);
}
