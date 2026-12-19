import type { RosterRow } from "@onatili/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ChevronRight, Download, GraduationCap, ListPlus, Search, Settings2, UserPlus } from "lucide-react";
import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { PayStateBadge } from "../components/payments/PayStateBadge";
import { AllUsers } from "../components/AllUsers";
import { GroupManager } from "../components/GroupManager";
import { Inbox } from "../components/Inbox";
import { AddOneModal } from "../components/student/AddOne";
import { ListModal, type ListKind } from "../components/student/ListModal";
import { Badge, Empty, PageHeader, Spinner, Avatar } from "../components/ui";
import { api, errMsg } from "../lib/api";
import { downloadFile, downloadedMsg } from "../lib/download";
import { fmtDate, fmtShortDateTime, fmtYmd } from "../lib/format";
import { can, isOwner } from "../lib/session";
import { useToast } from "../lib/toast";

/** O'quvchilar: guruhni tanlaysiz, ro'yxat chiqadi, o'quvchini bossangiz hammasi bitta joyda */
export function StudentsPage() {
  const [params, setParams] = useSearchParams();
  const groupId = params.get("group") ?? "";
  const [q, setQ] = useState("");
  // Bosh sahifadagi «O'quvchi qo'shish» (?add=1) oynani darhol ochadi
  // «Ota-onalar» sahifasidan (?add=phones) ota-ona raqamlari ro'yxati
  const add = params.get("add");
  const [adding, setAdding] = useState<"one" | "bulk" | null>(add === "phones" ? "bulk" : add ? "one" : null);
  const listKind: ListKind = add === "phones" ? "phones" : "students";
  const [managing, setManaging] = useState(params.get("groups") === "1");
  const groups = useQuery({ queryKey: ["groups"], queryFn: api.groups });
  const roster = useQuery({
    queryKey: ["roster", groupId, q.trim()],
    queryFn: () => api.roster(groupId, q.trim()),
    placeholderData: (p) => p,
    enabled: !!groupId,
  });
  const money = can("PAYMENTS");
  const active = groups.data?.filter((g) => g.isActive) ?? [];
  const setGroup = (g: string) => setParams(g ? { group: g } : {}, { replace: true });
  const toast = useToast();
  const exporting = useMutation({
    mutationFn: () => downloadFile("export-all", "onatili.xlsx"),
    onSuccess: (r) => toast(downloadedMsg(r)),
    onError: (e) => toast(errMsg(e), "error"),
  });

  return (
    <>
      <PageHeader
        title="Oʻquvchilar"
        subtitle="Oʻquvchilar, guruhlar va ota-onalar shu yerda. Oʻquvchini oʻzingiz kiritsangiz ham boʻladi: keyin u botda telefonini ulashsa, hisobi avtomatik bogʻlanadi."
        actions={
          <>
            {isOwner() && (
              <button
                className="btn-secondary"
                disabled={exporting.isPending}
                onClick={() => exporting.mutate()}
                title="Oʻquvchilar, davomat, toʻlovlar, ota-onalar va guruhlar: bitta Excel faylda"
              >
                <Download size={16} /> {exporting.isPending ? "Tayyorlanmoqda…" : "Excelʼga yuklash"}
              </button>
            )}
            <button className="btn-secondary" onClick={() => setManaging(true)}>
              <Settings2 size={16} /> Guruhlar
            </button>
            <button className="btn-secondary" onClick={() => setAdding("bulk")}>
              <ListPlus size={16} /> Roʻyxat bilan
            </button>
            <button className="btn-primary" onClick={() => setAdding("one")}>
              <UserPlus size={16} /> Oʻquvchi qoʻshish
            </button>
          </>
        }
      />

      <Inbox groups={groups.data ?? []} />

      <div className="no-scrollbar hscroll mb-3 flex gap-2 overflow-x-auto pb-1">
        <Chip on={!groupId} onClick={() => setGroup("")}>
          Hammasi
        </Chip>
        {active.map((g) => (
          <Chip key={g.id} on={groupId === g.id} onClick={() => setGroup(g.id)}>
            {g.name} <span className="font-medium">{g.studentCount}</span>
          </Chip>
        ))}
        <Chip on={groupId === "none"} onClick={() => setGroup("none")}>
          Online (guruhsiz)
        </Chip>
      </div>

      <div className="relative mb-3 max-w-md">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-4" />
        <input className="input pl-9" placeholder="Ism, @username, oʻzining yoki ota-onasining telefoni" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {!groupId && <AllUsers q={q.trim()} groups={groups.data ?? []} />}
      {!!groupId && roster.isPending && <Spinner className="text-ink-4" />}
      {!!groupId && roster.data?.length === 0 && (
        <Empty
          Icon={GraduationCap}
          title={q ? "Topilmadi" : "Bu yerda hali oʻquvchi yoʻq"}
          hint={q ? undefined : "«Oʻquvchi qoʻshish» yoki «Roʻyxat bilan» tugmasi orqali kiriting."}
        />
      )}
      {!!groupId && !!roster.data?.length && (
        <>
          <p className="mb-2 text-xs text-ink-3">{roster.data.length} ta oʻquvchi</p>
          <div className="card divide-y divide-line">
            {roster.data.map((r) => (
              <Row key={r.studentId} r={r} money={money} showGroup={groupId === "none"} />
            ))}
          </div>
        </>
      )}

      {managing && (
        <GroupManager
          groups={groups.data ?? []}
          onClose={() => {
            setManaging(false);
            if (params.get("groups")) setParams(groupId ? { group: groupId } : {}, { replace: true });
          }}
        />
      )}
      {adding === "one" && <AddOneModal groupId={groupId === "none" ? "" : groupId} onClose={() => setAdding(null)} />}
      {adding === "bulk" && <ListModal kind={listKind} groupId={groupId === "none" ? "" : groupId} onClose={() => setAdding(null)} />}
    </>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`h-9 shrink-0 whitespace-nowrap rounded-full px-4 text-sm font-bold ${on ? "bg-brand text-white" : "bg-surface-3 text-ink-2 hover:bg-surface-4"}`}
    >
      {children}
    </button>
  );
}

function Row({ r, money, showGroup }: { r: RosterRow; money: boolean; showGroup: boolean }) {
  const navigate = useNavigate();
  const soon = r.subscriptionEndsAt && new Date(r.subscriptionEndsAt).getTime() < Date.now() + 5 * 86_400_000;
  return (
    <button
      onClick={() => navigate(`/students/${r.studentId}`)}
      className="flex w-full flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-3 text-left transition-colors hover:bg-surface-2 active:bg-surface-3"
    >
      <Avatar name={r.name} />
      <div className="min-w-0 flex-1 sm:basis-0">
        <p className="truncate font-semibold">{r.name}</p>
        <p className="truncate text-xs text-ink-3">
          {[r.phone, r.username && `@${r.username}`, showGroup && (r.group?.name ?? "online")].filter(Boolean).join(" · ") || "maʼlumot yoʻq"}
        </p>
        {(r.lastActiveAt || r.startedOn) && (
          <p className="truncate text-[11px] text-ink-4">
            {[r.startedOn && `boshlagan ${fmtYmd(r.startedOn)}`, r.lastActiveAt && `oxirgi kirgan ${fmtShortDateTime(r.lastActiveAt)}`]
              .filter(Boolean)
              .join(" · ")}
          </p>
        )}
      </div>
      <div className="flex basis-full flex-wrap items-center gap-1 pl-[52px] sm:basis-auto sm:pl-0">
        {r.blocked && <Badge tone="red">bloklangan</Badge>}
        {r.accessMode === "FREE" && <Badge tone="blue">bepul ochiq</Badge>}
        {r.accessMode === "CLOSED" && <Badge tone="red">kirish yopiq</Badge>}
        {!r.telegramLinked && <Badge tone="amber">botga kirmagan</Badge>}
        {r.parents.approved ? (
          <Badge tone="green">ota-ona ✓</Badge>
        ) : r.parents.pending ? (
          <Badge tone="blue">ota-ona kutilmoqda</Badge>
        ) : r.parents.contacts ? (
          <Badge>ota-ona raqami bor</Badge>
        ) : (
          <Badge>ota-ona yoʻq</Badge>
        )}
        {money && r.payState && <PayStateBadge state={r.payState} />}
        {r.subscriptionEndsAt && <Badge tone={soon ? "amber" : "green"}>obuna {fmtDate(r.subscriptionEndsAt)} gacha</Badge>}
        {r.attendance30.total > 0 && (
          <Badge tone={r.attendance30.absent > r.attendance30.total / 3 ? "red" : "gray"}>
            davomat {r.attendance30.present}/{r.attendance30.total}
          </Badge>
        )}
      </div>
      <ChevronRight size={18} className="hidden text-ink-4 sm:block" />
    </button>
  );
}
