import type { AdminGroup, InboxView, NewcomerRow } from "@onatili/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, ArchiveRestore, Ban, UserCheck } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Newcomer } from "./NewcomerCard";
import { ConfirmButton } from "./ui";
import { api, errMsg } from "../lib/api";
import { can } from "../lib/session";
import { useToast } from "../lib/toast";

const DAY = 86_400_000;
const TABS: { id: InboxView; label: string; hint: string }[] = [
  { id: "active", label: "Faol", hint: "Oxirgi 30 kunda kirgan yoki botni ochganlar. Birinchi shularni koʻrib chiqing." },
  { id: "old", label: "Eski soʻrovlar", hint: "30 kundan beri jim turganlar. 90 kundan koʻp faolsiz va hech narsa qilmaganlar oʻzi arxivga oʻtadi." },
  { id: "archive", label: "Arxiv", hint: "Oʻchirilmagan: istalgan paytda navbatga qaytarish mumkin." },
];
const AGES = [
  { id: "all", label: "Hamma vaqt", days: 0 },
  { id: "7", label: "7 kun ichida", days: 7 },
  { id: "30", label: "30 kun ichida", days: 30 },
  { id: "90", label: "90 kun ichida", days: 90 },
  { id: "older", label: "90 kundan eski", days: -90 },
] as const;

/** Yangi kirganlar: Faol / Eski so'rovlar / Arxiv bo'limlari, filtrlar va ko'pini birdaniga hal qilish */
export function NewcomersPanel({ groups }: { groups: AdminGroup[] }) {
  const toast = useToast();
  const qc = useQueryClient();
  const isTeacher = can("STUDENT_ACCESS");
  const [view, setView] = useState<InboxView>("active");
  const [age, setAge] = useState<(typeof AGES)[number]["id"]>("all");
  const [essay, setEssay] = useState<"all" | "yes" | "no">("all");
  const [dupOnly, setDupOnly] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [groupId, setGroupId] = useState("");
  const q = useQuery({ queryKey: ["newcomers", view], queryFn: () => api.newcomers(view), refetchInterval: 30_000 });
  const activeGroups = groups.filter((g) => g.isActive);
  const counts = q.data?.counts;
  const rows = useMemo(() => filterRows(q.data?.rows ?? [], age, essay, dupOnly), [q.data, age, essay, dupOnly]);
  useEffect(() => {
    setPicked(new Set());
  }, [view]);
  const chosen = rows.filter((r) => picked.has(r.studentId)).map((r) => r.studentId);
  const bulk = useMutation({
    mutationFn: (action: "group" | "online" | "archive" | "restore" | "reject") =>
      api.reviewBulk({ ids: chosen, action, groupId: action === "group" ? groupId || activeGroups[0]?.id : undefined }),
    onSuccess: (r) => {
      toast(`${r.done} ta oʻquvchi hal qilindi${r.skipped ? `, ${r.skipped} tasi oʻtkazib yuborildi` : ""}`);
      setPicked(new Set());
      for (const k of ["newcomers", "duplicates", "roster", "groups", "dashboard"]) qc.invalidateQueries({ queryKey: [k] });
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  const toggle = (id: string, on: boolean) => setPicked((p) => new Set(on ? [...p, id] : [...p].filter((x) => x !== id)));
  const allOn = rows.length > 0 && chosen.length === rows.length;
  return (
    <section className="mt-3">
      <div role="tablist" className="mb-2 flex flex-wrap gap-1.5">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={view === t.id}
            onClick={() => setView(t.id)}
            className={`h-9 rounded-full px-3 text-sm font-semibold ${view === t.id ? "bg-ink text-white" : "bg-surface-3 text-ink-2 hover:bg-surface-4"}`}
          >
            {t.label} <span className="tabular-nums opacity-70">{counts?.[t.id] ?? 0}</span>
          </button>
        ))}
      </div>
      <p className="mb-2 text-xs text-ink-2">{TABS.find((t) => t.id === view)?.hint}</p>
      <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
        <select className="input h-9 w-auto py-0" value={age} onChange={(e) => setAge(e.target.value as typeof age)} aria-label="Oxirgi faollik">
          {AGES.map((a) => (
            <option key={a.id} value={a.id}>
              {a.label}
            </option>
          ))}
        </select>
        <select className="input h-9 w-auto py-0" value={essay} onChange={(e) => setEssay(e.target.value as typeof essay)} aria-label="Esse">
          <option value="all">Esse: hammasi</option>
          <option value="yes">Essesi bor</option>
          <option value="no">Essesi yoʻq</option>
        </select>
        <label className="inline-flex h-9 items-center gap-1.5 text-xs font-semibold text-ink-2">
          <input type="checkbox" checked={dupOnly} onChange={(e) => setDupOnly(e.target.checked)} className="h-4 w-4 accent-brand" /> Faqat takroriylar
        </label>
      </div>
      {rows.length > 0 && (
        <div className="mb-2 flex flex-wrap items-center gap-2 rounded-xl bg-surface-3 p-2">
          <label className="inline-flex h-9 items-center gap-2 text-xs font-bold text-ink-2">
            <input
              type="checkbox"
              checked={allOn}
              onChange={(e) => setPicked(e.target.checked ? new Set(rows.map((r) => r.studentId)) : new Set())}
              className="h-5 w-5 accent-brand"
            />
            {chosen.length ? `Tanlandi: ${chosen.length}` : `Hammasini tanlash (${rows.length})`}
          </label>
          {chosen.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {view !== "archive" && activeGroups.length > 0 && (
                <div className="flex">
                  <select
                    className="input h-9 w-auto rounded-r-none border-r-0 py-0"
                    value={groupId || activeGroups[0]?.id}
                    onChange={(e) => setGroupId(e.target.value)}
                    aria-label="Guruh"
                  >
                    {activeGroups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                  <button className="btn-primary btn-sm h-9 rounded-l-none" disabled={bulk.isPending} onClick={() => bulk.mutate("group")}>
                    <UserCheck size={14} /> Guruhga
                  </button>
                </div>
              )}
              <button className="btn-secondary btn-sm h-9" disabled={bulk.isPending} onClick={() => bulk.mutate("online")}>
                Online oʻquvchi
              </button>
              <button
                className="btn-ghost btn-sm h-9 text-ink-2"
                disabled={bulk.isPending}
                onClick={() => bulk.mutate(view === "archive" ? "restore" : "archive")}
              >
                {view === "archive" ? <ArchiveRestore size={14} /> : <Archive size={14} />} {view === "archive" ? "Navbatga qaytarish" : "Arxivga"}
              </button>
              {isTeacher && (
                <ConfirmButton
                  label={`${chosen.length} ta rad etilsinmi?`}
                  className="btn-ghost btn-sm h-9 text-red-600"
                  onConfirm={() => bulk.mutate("reject")}
                >
                  <Ban size={14} /> Rad etish
                </ConfirmButton>
              )}
            </div>
          )}
        </div>
      )}
      <div className="space-y-2">
        {rows.map((s) => (
          <Newcomer key={s.studentId} s={s} groups={activeGroups} selected={picked.has(s.studentId)} onSelect={(on) => toggle(s.studentId, on)} />
        ))}
        {!rows.length && !q.isLoading && <p className="py-4 text-center text-sm text-ink-3">Bu boʻlimda hech kim yoʻq</p>}
      </div>
    </section>
  );
}

function filterRows(rows: NewcomerRow[], age: (typeof AGES)[number]["id"], essay: "all" | "yes" | "no", dupOnly: boolean) {
  const days = AGES.find((a) => a.id === age)?.days ?? 0;
  const now = Date.now();
  return rows.filter((r) => {
    const seen = now - new Date(r.lastSeenAt).getTime();
    if (days > 0 && seen > days * DAY) return false;
    if (days < 0 && seen <= -days * DAY) return false;
    if (essay === "yes" && !r.activity.essays) return false;
    if (essay === "no" && r.activity.essays) return false;
    return !dupOnly || r.duplicateOf.length > 0;
  });
}
