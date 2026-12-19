import type { AdminGroup, DuplicateRow } from "@onatili/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeftRight, ChevronDown, Inbox as InboxIcon, Link2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { NewcomersPanel } from "./NewcomersPanel";
import { Badge, ConfirmButton } from "./ui";
import { api, errMsg } from "../lib/api";
import { can } from "../lib/session";
import { useToast } from "../lib/toast";
import { LinkCard } from "../pages/ParentsPage";

/**
 * "Ko'rib chiqish kerak": botdan o'zi kirgan yangi o'quvchilar (guruhga qo'shish / online qoldirish /
 * bloklash / o'chirish) va ota-ona so'rovlari (tasdiqlash / rad etish) — hammasi bitta joyda.
 */
export function Inbox({ groups }: { groups: AdminGroup[] }) {
  const news = useQuery({ queryKey: ["newcomers"], queryFn: () => api.newcomers(), refetchInterval: 30_000 });
  const parents = useQuery({ queryKey: ["parent-links", "PENDING"], queryFn: () => api.parentLinks("PENDING"), refetchInterval: 30_000 });
  const isTeacher = can("STUDENT_ACCESS");
  const dups = useQuery({ queryKey: ["duplicates"], queryFn: api.duplicates, enabled: isTeacher, refetchInterval: 60_000 });
  const n = news.data?.total ?? 0;
  const oldN = (news.data?.counts.old ?? 0) + (news.data?.counts.archive ?? 0);
  const p = parents.data?.length ?? 0;
  const d = dups.data?.length ?? 0;
  const [open, setOpen] = useState(() => readOpen());
  const toggle = () => {
    setOpen(!open);
    writeOpen(!open);
  };
  if (!n && !p && !d && !oldN) return null;
  const parts = [d && `ikki marta: ${d}`, n && `yangi kirganlar: ${n}`, p && `ota-ona so'rovlari: ${p}`, !n && oldN && `eski so'rovlar: ${oldN}`]
    .filter(Boolean)
    .join(" · ");
  return (
    <section className="card mb-4 overflow-hidden">
      {/* O'quvchilar ko'payganda blok ro'yxat va guruh tablarini pastga surib yubormasligi uchun: yig'iladi, ochilganda balandligi cheklangan */}
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-left transition-colors hover:bg-surface-2 sm:px-5"
      >
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-surface-3 text-ink-2">
          <InboxIcon size={18} />
        </span>
        <span className="text-[16px] font-semibold text-ink sm:text-[15px]">Ko'rib chiqish kerak</span>
        <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-500 px-1.5 text-[11px] font-bold tabular-nums text-white">
          {n + p + d}
        </span>
        {/* Telefonda izoh alohida qatorda: sarlavha yonida siqilib «yangi kirganla…» bo'lib qolmasin */}
        <span className="order-last w-full text-xs text-ink-2 sm:order-none sm:w-auto sm:min-w-0 sm:flex-1 sm:truncate">{parts}</span>
        <span className="flex-1 sm:hidden" />
        <ChevronDown size={18} className={`shrink-0 text-ink-3 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="max-h-[60vh] overflow-y-auto border-t border-line bg-surface-2/50 px-4 pb-4 sm:px-5">
          {d > 0 && (
            <>
              <p className="mb-2 mt-3 text-sm font-bold text-ink-2">Bitta o'quvchi ikki marta ({d})</p>
              <p className="mb-3 text-xs text-ink-2">
                Chapda — botga kirgan hisob, o'ngda — siz qo'lda kiritgan yozuv. Bitta odam bo'lsa, birlashtiring: ism, guruh, davomat va to'lovlar botdagi
                hisobga o'tadi, ortiqcha yozuv yo'qoladi.
              </p>
              <div className="space-y-2">
                {dups.data!.map((r) => (
                  <Duplicate key={r.placeholder.id} r={r} />
                ))}
              </div>
            </>
          )}
          {n + (news.data?.counts.old ?? 0) + (news.data?.counts.archive ?? 0) > 0 && <NewcomersPanel groups={groups} />}
          {p > 0 && (
            <>
              <p className="mb-2 mt-5 flex items-center justify-between text-sm font-bold text-ink-2">
                <span>Ota-ona so'rovlari ({p})</span>
                <Link to="/parents" className="text-xs font-bold text-brand hover:underline">
                  Tasdiqlangan va rad etilganlar →
                </Link>
              </p>
              <p className="mb-3 text-xs text-ink-2">Raqamga qo'ng'iroq qilib, haqiqatan ota-onasi ekanini tekshiring.</p>
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                {parents.data!.map((l) => (
                  <LinkCard key={l.id} link={l} />
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}

const OPEN_KEY = "inbox-open";
function readOpen() {
  try {
    return localStorage.getItem(OPEN_KEY) === "1";
  } catch {
    return false;
  }
}
function writeOpen(v: boolean) {
  try {
    localStorage.setItem(OPEN_KEY, v ? "1" : "0");
  } catch {
    /* saqlab bo'lmasa ham ishlayveradi */
  }
}

function Duplicate({ r }: { r: DuplicateRow }) {
  const toast = useToast();
  const qc = useQueryClient();
  const link = useMutation({
    mutationFn: () => api.linkStudent(r.student.id, r.placeholder.id),
    onSuccess: (res) => {
      toast(`${res.name}: yozuvlar birlashtirildi`);
      for (const k of ["duplicates", "newcomers", "roster", "groups", "dashboard"]) qc.invalidateQueries({ queryKey: [k] });
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  const s = r.student;
  const ph = r.placeholder;
  // Birlashtirilganda qo'lda kiritilgan yozuvning guruhi ustun (ustoz o'zi yozgan)
  const moves = ph.groupName && s.groupName && ph.groupName !== s.groupName;
  return (
    <div className="card flex flex-wrap items-center gap-3 p-3">
      <Link to={`/students/${s.id}`} className="min-w-0 flex-1 basis-56">
        <p className="truncate font-bold">{s.name}</p>
        <p className="truncate text-xs text-ink-3">{[s.username && `@${s.username}`, s.phone, s.groupName ?? "guruhsiz"].filter(Boolean).join(" · ")}</p>
        <p className="mt-0.5 text-[11px]">
          {s.parentStatus === "APPROVED" ? (
            <Badge tone="green">ota-ona ✓</Badge>
          ) : s.parentStatus === "PENDING" ? (
            <Badge tone="blue">ota-ona kutilmoqda</Badge>
          ) : (
            <Badge>ota-ona yo'q</Badge>
          )}
        </p>
      </Link>
      <ArrowLeftRight size={16} className="shrink-0 text-ink-4" />
      <Link to={`/students/${ph.id}`} className="min-w-0 flex-1 basis-56">
        <p className="truncate font-bold">{ph.name}</p>
        <p className="truncate text-xs text-ink-3">{[ph.groupName ?? "guruhsiz", "botga kirmagan", `davomat: ${ph.attendance}`].join(" · ")}</p>
        {moves && <p className="mt-0.5 text-[11px] font-semibold text-amber-700">Guruhi boshqa: birlashtirilsa {ph.groupName} guruhiga o'tadi</p>}
      </Link>
      <ConfirmButton label="Bitta odammi? Birlashtirilsinmi?" className="btn-primary btn-sm h-9" onConfirm={() => !link.isPending && link.mutate()}>
        <Link2 size={14} /> Birlashtirish
      </ConfirmButton>
    </div>
  );
}
