import { formatSum, type AdminStudent, type AdminSubscription } from "@onatili/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Gift, Search, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { OfflineLedgerView } from "./OfflineLedger";
import { PaymentList } from "../components/payments/PaymentCard";
import { PendingReceipts } from "../components/payments/PendingReceipts";
import { Badge, ConfirmButton, Empty, Field, Modal, PageHeader, Segmented } from "../components/ui";
import { LogoLoader } from "@onatili/ui/loader";
import { matches } from "../lib/search";
import { api, errMsg } from "../lib/api";
import { fmtDate } from "../lib/format";
import { useToast } from "../lib/toast";

// R-12: uch bo'lim. Kutilayotgan cheklar (guruh va online) har doim tepada; tarix (tasdiqlangan/rad etilgan) alohida
type Tab = "OFFLINE" | "SUBS" | "HISTORY";
const TABS: Tab[] = ["OFFLINE", "SUBS", "HISTORY"];
const date = fmtDate;

export function PaymentsPage() {
  const [params, setParams] = useSearchParams();
  const raw = params.get("tab") ?? "";
  // Eski havolalar: ?tab=PENDING — guruhlar (cheklar tepasida), APPROVED/REJECTED — tarix
  const tab: Tab = TABS.includes(raw as Tab) ? (raw as Tab) : raw === "APPROVED" || raw === "REJECTED" ? "HISTORY" : "OFFLINE";
  const setTab = (t: Tab) => setParams(t === "OFFLINE" ? {} : { tab: t }, { replace: true });
  const [history, setHistory] = useState<"APPROVED" | "REJECTED">(raw === "REJECTED" ? "REJECTED" : "APPROVED");
  const [granting, setGranting] = useState(false);
  const [q, setQ] = useState("");
  const clear = () => setQ("");

  return (
    <>
      <PageHeader
        title="Toʻlovlar"
        subtitle={
          tab === "OFFLINE"
            ? "Qarzdorlar birinchi. Naqd yoki kartaga toʻlasa «Toʻladi»ni bosing: summa va davr tayyor."
            : tab === "SUBS"
              ? "Online obuna: oʻquvchi kartaga pul oʻtkazib chek yuboradi, tasdiqlansa obuna ochiladi."
              : "Tasdiqlangan va rad etilgan cheklar."
        }
        actions={
          tab === "SUBS" && (
            <button className="btn-secondary" onClick={() => setGranting(true)}>
              <Gift size={16} /> Qoʻlda obuna berish
            </button>
          )
        }
      />
      <PendingReceipts />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Segmented
          value={tab}
          onChange={setTab}
          options={
            [
              ["OFFLINE", "Guruhlar"],
              ["SUBS", "Online obunalar"],
              ["HISTORY", "Cheklar tarixi"],
            ] as const
          }
        />
        <div className="relative w-full sm:w-80">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-4" />
          <input className="input pl-9 pr-8" placeholder="Ism, @username, telefon, summa..." value={q} onChange={(e) => setQ(e.target.value)} />
          {q && (
            <button type="button" onClick={clear} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-4 hover:text-ink" aria-label="Tozalash">
              <X size={15} />
            </button>
          )}
        </div>
      </div>
      {tab === "SUBS" ? (
        <Subscribers q={q} onClearSearch={clear} />
      ) : tab === "OFFLINE" ? (
        <OfflineLedgerView q={q} onClearSearch={clear} />
      ) : (
        <>
          <div className="mb-3">
            <Segmented
              value={history}
              onChange={setHistory}
              options={
                [
                  ["APPROVED", "Tasdiqlangan"],
                  ["REJECTED", "Rad etilgan"],
                ] as const
              }
            />
          </div>
          <PaymentList status={history} q={q} onClearSearch={clear} />
        </>
      )}
      {granting && <GrantModal onClose={() => setGranting(false)} />}
    </>
  );
}

function Subscribers({ q, onClearSearch }: { q: string; onClearSearch: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [view, setView] = useState<"all" | "soon" | "lapsed">("all");
  const subs = useQuery({ queryKey: ["subscriptions"], queryFn: api.subscriptions });
  const cancel = useMutation({
    mutationFn: (id: string) => api.cancelSubscription(id),
    onSuccess: () => {
      toast("Obuna bekor qilindi");
      qc.invalidateQueries({ queryKey: ["subscriptions"] });
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  if (subs.isPending) return <LogoLoader small className="py-24" />;
  const soon = Date.now() + 7 * 86_400_000;
  // Bir o'quvchining ketma-ket obunalaridan oxirgisi "tugash sanasi" hisoblanadi
  const lastEnd = new Map<string, number>();
  for (const s of subs.data?.active ?? []) lastEnd.set(s.student.id, Math.max(lastEnd.get(s.student.id) ?? 0, new Date(s.endsAt).getTime()));
  const base =
    view === "lapsed"
      ? (subs.data?.lapsed ?? [])
      : (subs.data?.active ?? []).filter(
          (s) => view === "all" || (lastEnd.get(s.student.id)! <= soon && new Date(s.endsAt).getTime() === lastEnd.get(s.student.id)),
        );
  const needle = q.trim();
  const rows = base.filter((s) => matches(q, s.student.name, s.student.username, s.student.phone, s.planName));
  const soonCount = [...lastEnd.values()].filter((t) => t <= soon).length;
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {(
          [
            ["all", `Faol (${lastEnd.size})`],
            ["soon", `7 kunda tugaydi (${soonCount})`],
            ["lapsed", `Uzaytirmagan (${subs.data?.lapsed.length ?? 0})`],
          ] as const
        ).map(([k, l]) => (
          <button
            key={k}
            onClick={() => setView(k)}
            className={`h-9 shrink-0 rounded-full px-4 text-sm font-bold ${view === k ? "bg-brand text-white" : "bg-surface-3 text-ink-2 hover:bg-surface-4"}`}
          >
            {l}
          </button>
        ))}
        {needle && (
          <span className="ml-auto text-xs text-ink-3">
            {rows.length} / {base.length} ta obuna topildi
          </span>
        )}
      </div>
      <p className="mb-2 text-xs text-ink-3">
        {view === "lapsed"
          ? "Soʻnggi 30 kunda obunasi tugagan va uzaytirmagan oʻquvchilar. Ularga qoʻngʻiroq qilib eslatish mumkin."
          : "Bot oʻquvchiga obuna tugashiga 3 kun va 1 kun qolganda hamda tugagan kuni avtomatik eslatadi."}
      </p>
      {!rows.length ? (
        <Empty
          title={needle ? "Obuna topilmadi" : view === "lapsed" ? "Uzaytirmagan oʻquvchi yoʻq" : "Roʻyxat boʻsh"}
          hint={needle ? `«${q.trim()}» soʻrovi boʻyicha hech qanday obuna topilmadi` : undefined}
          action={
            needle ? (
              <button className="btn-secondary btn-sm" onClick={onClearSearch}>
                Qidiruvni tozalash
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="card divide-y divide-line">
          {rows.map((s: AdminSubscription) => (
            <div key={s.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{s.student.name}</p>
                <p className="truncate text-xs text-ink-3">
                  {s.student.username ? `@${s.student.username} · ` : ""}
                  {s.planName}
                  {s.student.phone && (
                    <a href={`tel:${s.student.phone}`} className="ml-2 font-semibold text-brand">
                      {s.student.phone}
                    </a>
                  )}
                </p>
              </div>
              {view === "lapsed" ? (
                <Badge tone="red">{date(s.endsAt)} da tugagan</Badge>
              ) : (
                <>
                  <Badge tone={new Date(s.endsAt).getTime() < soon ? "amber" : "green"}>
                    {new Date(s.startsAt).getTime() > Date.now() ? `${date(s.startsAt)} dan ` : ""}
                    {date(s.endsAt)} gacha
                  </Badge>
                  <ConfirmButton label="Obuna bekor qilinsinmi?" onConfirm={() => cancel.mutate(s.id)}>
                    Bekor qilish
                  </ConfirmButton>
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function GrantModal({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [student, setStudent] = useState<AdminStudent | null>(null);
  const [planId, setPlanId] = useState("");
  const [note, setNote] = useState("Naqd toʻlov");
  const plans = useQuery({ queryKey: ["plans"], queryFn: api.plans });
  const active = plans.data?.filter((p) => p.isActive) ?? [];
  const found = useQuery({ queryKey: ["student-search", search], queryFn: () => api.searchStudents(search), enabled: search.trim().length >= 2 });
  const firstId = active[0]?.id;
  useEffect(() => {
    if (!planId && firstId) setPlanId(firstId);
  }, [firstId, planId]);
  const grant = useMutation({
    mutationFn: () => api.grantSubscription({ userId: student!.userId, planId, note: note.trim() || null }),
    onSuccess: (r) => {
      toast(`Obuna berildi: ${date(r.endsAt)} gacha`);
      qc.invalidateQueries({ queryKey: ["subscriptions"] });
      qc.invalidateQueries({ queryKey: ["payments"] });
      onClose();
    },
    onError: (e) => toast(errMsg(e), "error"),
  });

  return (
    <Modal
      title="Qoʻlda obuna berish"
      onClose={onClose}
      footer={
        <>
          <button className="btn-secondary" onClick={onClose}>
            Bekor qilish
          </button>
          <button className="btn-primary" disabled={!student || !planId || grant.isPending} onClick={() => grant.mutate()}>
            <Check size={16} /> Obuna berish
          </button>
        </>
      }
    >
      <p className="mb-4 text-sm text-ink-2">Naqd toʻlagan yoki imtiyozli oʻquvchilar uchun. Faol obunasi boʻlsa, uning oxiridan uzaytiriladi.</p>
      <div className="space-y-4">
        <Field label="Oʻquvchi">
          {student ? (
            <div className="flex items-center gap-2 rounded-lg border border-brand bg-brand-soft px-3 py-2">
              <span className="min-w-0 flex-1 truncate text-sm font-bold">
                {student.name} {student.username ? <span className="font-normal text-ink-3">@{student.username}</span> : null}
              </span>
              <button className="btn-ghost btn-sm" onClick={() => setStudent(null)}>
                Oʻzgartirish
              </button>
            </div>
          ) : (
            <>
              <input
                className="input"
                autoFocus
                placeholder="Ism, username yoki telefon (kamida 2 belgi)"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {found.data && (
                <div className="mt-2 max-h-56 divide-y divide-line overflow-y-auto rounded-lg border border-line">
                  {found.data.length === 0 && <p className="px-3 py-2 text-sm text-ink-3">Topilmadi</p>}
                  {found.data.map((s) => (
                    <button key={s.userId} className="block w-full px-3 py-2 text-left text-sm hover:bg-surface-2" onClick={() => setStudent(s)}>
                      <b>{s.name}</b> <span className="text-ink-3">{[s.username && `@${s.username}`, s.phone, s.groupName].filter(Boolean).join(" · ")}</span>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </Field>
        <Field label="Tarif">
          <select className="input" value={planId} onChange={(e) => setPlanId(e.target.value)}>
            {active.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {p.durationDays} kun · {formatSum(p.priceUzs)} soʻm
              </option>
            ))}
          </select>
        </Field>
        <Field label="Izoh">
          <input className="input" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}
