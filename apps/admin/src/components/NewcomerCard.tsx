import type { AdminGroup, NewcomerRow } from "@onatili/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Archive, ArchiveRestore, Ban, BookOpen, ChevronRight, ClipboardList, FileText, Link2, Trash2, UserCheck } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Badge, ConfirmButton } from "./ui";
import { api, errMsg } from "../lib/api";
import { fmtShortDateTime } from "../lib/format";
import { can } from "../lib/session";
import { useToast } from "../lib/toast";

/** Bitta o'quvchi ustidagi amallar: har biri tugagach ro'yxatlarni yangilaydi */
function useNewcomerActions(s: NewcomerRow) {
  const toast = useToast();
  const qc = useQueryClient();
  const done = (msg: string) => {
    toast(msg);
    for (const k of ["newcomers", "duplicates", "roster", "groups", "dashboard"]) qc.invalidateQueries({ queryKey: [k] });
  };
  const accept = useMutation({
    mutationFn: (g: string | null) => api.acceptStudent(s.studentId, g),
    onSuccess: (_r, g) => done(g ? `${s.name} guruhga qoʻshildi` : `${s.name} online oʻquvchi sifatida qoldi`),
    onError: (e) => toast(errMsg(e), "error"),
  });
  const block = useMutation({
    mutationFn: () => api.blockStudent(s.studentId, true, "Begona: ustoz oʻquvchisi emas"),
    onSuccess: () => done(`${s.name} bloklandi`),
    onError: (e) => toast(errMsg(e), "error"),
  });
  const del = useMutation({
    mutationFn: () => api.deleteStudent(s.studentId, true),
    onSuccess: () => done(`${s.name} oʻchirildi`),
    onError: (e) => toast(errMsg(e), "error"),
  });
  const link = useMutation({
    mutationFn: (placeholderId: string) => api.linkStudent(s.studentId, placeholderId),
    onSuccess: (r) => done(`${r.name} Telegram hisobiga ulandi`),
    onError: (e) => toast(errMsg(e), "error"),
  });
  const merge = useMutation({
    mutationFn: (keepId: string) => api.mergeStudent(keepId, s.studentId),
    onSuccess: (r) => done(`${r.name}: ikkinchi hisob birlashtirildi`),
    onError: (e) => toast(errMsg(e), "error"),
  });
  const archive = useMutation({
    mutationFn: (on: boolean) => api.reviewBulk({ ids: [s.studentId], action: on ? "archive" : "restore" }),
    onSuccess: (_r, on) => done(on ? `${s.name} arxivga olindi` : `${s.name} navbatga qaytarildi`),
    onError: (e) => toast(errMsg(e), "error"),
  });
  const busy = merge.isPending || archive.isPending || accept.isPending || block.isPending || del.isPending || link.isPending;
  return { accept, block, del, link, merge, archive, busy };
}

/** «Ko'rib chiqish» navbatidagi bitta o'quvchi kartasi: tanlash, guruhga/online, arxivga, takroriyni birlashtirish, bloklash */
export function Newcomer({ s, groups, selected, onSelect }: { s: NewcomerRow; groups: AdminGroup[]; selected: boolean; onSelect: (on: boolean) => void }) {
  const { accept, block, del, link, merge, archive, busy } = useNewcomerActions(s);
  const isTeacher = can("STUDENT_ACCESS");
  const [groupId, setGroupId] = useState(groups[0]?.id ?? "");
  const act = s.activity;
  return (
    <div className={`card flex flex-wrap items-center gap-3 p-3 ${selected ? "ring-2 ring-brand/40" : ""}`}>
      <input
        type="checkbox"
        checked={selected}
        onChange={(e) => onSelect(e.target.checked)}
        aria-label={`${s.name} ni tanlash`}
        className="h-5 w-5 shrink-0 accent-brand"
      />
      <Link to={`/students/${s.studentId}`} className="flex min-w-0 flex-1 basis-52 items-center gap-3">
        {s.photoUrl ? (
          <img src={s.photoUrl} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover" />
        ) : (
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-4 font-bold text-ink-2">{s.name.slice(0, 1)}</span>
        )}
        <div className="min-w-0">
          <p className="flex items-center gap-1 truncate font-bold">
            {s.name} <ChevronRight size={14} className="shrink-0 text-ink-5" />
          </p>
          <p className="truncate text-xs text-ink-3">
            {[s.username && `@${s.username}`, s.phone, `kirdi ${fmtShortDateTime(s.createdAt)}`, `oxirgi: ${fmtShortDateTime(s.lastSeenAt)}`]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-ink-3">
            {!s.nameConfirmed && <Badge tone="amber">ismini hali yozmagan</Badge>}
            {s.parentStatus === "APPROVED" ? (
              <Badge tone="green">ota-ona ✓</Badge>
            ) : s.parentStatus === "PENDING" ? (
              <Badge tone="blue">ota-ona kutilmoqda</Badge>
            ) : (
              <Badge>ota-ona yoʻq</Badge>
            )}
            <span className="inline-flex items-center gap-0.5">
              <BookOpen size={11} /> {act.lessons}
            </span>
            <span className="inline-flex items-center gap-0.5">
              <ClipboardList size={11} /> {act.tests}
            </span>
            <span className="inline-flex items-center gap-0.5">
              <FileText size={11} /> {act.essays}
            </span>
          </p>
        </div>
      </Link>
      {s.duplicateOf.length > 0 && isTeacher && (
        <div className="basis-full rounded-xl border border-amber-500/30 bg-amber-50 p-2">
          <p className="mb-1 text-xs font-bold text-amber-800">
            Bir xil ism yoki telefon: ikki marta kirgan boʻlishi mumkin. Birlashtirsangiz, bu hisob quyidagisiga qoʻshiladi:
          </p>
          <div className="flex flex-wrap gap-2">
            {s.duplicateOf.map((m) => (
              <ConfirmButton
                key={m.studentId}
                label={`${m.name} ga birlashtirilsinmi?`}
                className="btn-secondary btn-sm h-9"
                onConfirm={() => merge.mutate(m.studentId)}
              >
                <Link2 size={14} /> {m.name}
              </ConfirmButton>
            ))}
          </div>
        </div>
      )}
      {s.matches.length > 0 && (
        <div className="basis-full rounded-xl border border-emerald-500/20 bg-emerald-50 p-2">
          <p className="mb-1 text-xs font-bold text-emerald-800">Roʻyxatingizdagi shu oʻquvchi boʻlishi mumkin:</p>
          <div className="flex flex-wrap gap-2">
            {s.matches.map((m) => {
              const who = `${m.name}${m.groupName ? ` · ${m.groupName}` : ""}`;
              return isTeacher ? (
                <ConfirmButton
                  key={m.studentId}
                  label={`${m.name} bilan birlashtirilsinmi?`}
                  className="btn-secondary btn-sm h-9"
                  onConfirm={() => link.mutate(m.studentId)}
                >
                  <Link2 size={14} /> {who}
                </ConfirmButton>
              ) : (
                <Badge key={m.studentId}>{who}</Badge>
              );
            })}
          </div>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {groups.length > 0 && (
          <div className="flex">
            <select className="input h-9 rounded-r-none border-r-0 py-0" value={groupId} onChange={(e) => setGroupId(e.target.value)} aria-label="Guruh">
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
            <button className="btn-primary btn-sm h-9 rounded-l-none" disabled={busy || !groupId} onClick={() => accept.mutate(groupId)}>
              <UserCheck size={14} /> Guruhga
            </button>
          </div>
        )}
        <button className="btn-secondary btn-sm h-9" disabled={busy} onClick={() => accept.mutate(null)}>
          Online oʻquvchi
        </button>
        <button className="btn-ghost btn-sm h-9 text-ink-2" disabled={busy} onClick={() => archive.mutate(!s.archivedAt)}>
          {s.archivedAt ? <ArchiveRestore size={14} /> : <Archive size={14} />} {s.archivedAt ? "Qaytarish" : "Arxivga"}
        </button>
        {isTeacher && (
          <>
            <ConfirmButton label="Bloklansinmi?" className="btn-ghost btn-sm h-9 text-ink-2" onConfirm={() => block.mutate()}>
              <Ban size={14} /> Bloklash
            </ConfirmButton>
            <ConfirmButton label="Korzinkaga oʻtsinmi?" className="btn-ghost btn-sm h-9 text-red-600" onConfirm={() => del.mutate()}>
              <Trash2 size={14} /> Oʻchirish
            </ConfirmButton>
          </>
        )}
      </div>
    </div>
  );
}
