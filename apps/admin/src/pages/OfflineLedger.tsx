import { currentMonth, formatSum, monthLabel, PAY_GRACE_DAYS, type OfflineLedger, type OfflineLedgerRow, type OfflinePayState } from "@onatili/shared";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, ChevronLeft, ChevronRight, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { PayDialog } from "../components/PayDialog";
import { FeeDialog } from "../components/payments/FeeDialog";
import { LedgerRow } from "../components/payments/LedgerRow";
import { RemindDialog } from "../components/payments/RemindDialog";
import { Empty, Spinner } from "../components/ui";
import { LogoLoader } from "@onatili/ui/loader";
import { matches } from "../lib/search";
import { api, errMsg } from "../lib/api";
import { fmtShortDateTime } from "../lib/format";
import { useToast } from "../lib/toast";

const shiftMonth = (m: string, by: number) => {
  const d = new Date(`${m}-15T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + by);
  return d.toISOString().slice(0, 7);
};

type Filter = "ALL" | "DEBTOR" | "WAITING" | "NO_START" | "PAID" | "FREE";
const FILTERS: [Filter, string, OfflinePayState[] | null][] = [
  ["ALL", "Hammasi", null],
  ["DEBTOR", "Qarzdor", ["DEBTOR"]],
  ["WAITING", "Kutilmoqda", ["NEW", "DUE"]],
  ["NO_START", "Sanasi yoʻq", ["NO_START"]],
  ["PAID", "Toʻlagan", ["PAID"]],
  ["FREE", "Bepul", ["FREE"]],
];
const HINTS: Record<Exclude<Filter, "ALL">, string> = {
  DEBTOR: `Toʻlov kunidan ${PAY_GRACE_DAYS} kundan koʻp oʻtgan. Aslida toʻlagan boʻlsa, «Toʻladi»ni bosib, pul olingan kunni yozing.`,
  WAITING: `Yangi oʻquvchi yoki davri endi tugagan: ${PAY_GRACE_DAYS} kun muhlat bor, qarzdor emas.`,
  NO_START: "Boshlagan sanasi yoʻq, qarzini hisoblab boʻlmaydi. Tugmadagi sana — davomatdagi birinchi darsi.",
  PAID: "Bugungi kun toʻlangan davr ichida.",
  FREE: "Oylik narxi 0: qarzdorlarga qoʻshilmaydi, eslatma bormaydi.",
};

const ALL = "ALL";
const ORDER: OfflinePayState[] = ["DEBTOR", "NO_START", "DUE", "NEW", "PAID", "FREE"];
type Row = OfflineLedgerRow & { groupName: string };

/** Hamma guruhni bitta ro'yxatga birlashtiradi: qarzdorlar tepada, ichida eng uzoq kechikkani birinchi */
function mergeLedgers(list: OfflineLedger[]) {
  const rows: Row[] = list
    .flatMap((l) => l.rows.map((r) => ({ ...r, groupName: l.group.name })))
    .sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state) || b.days - a.days || a.name.localeCompare(b.name));
  const sum = (k: keyof OfflineLedger["totals"]) => list.reduce((t, l) => t + l.totals[k], 0);
  return { rows, receivedUzs: sum("receivedUzs"), sumUzs: sum("sumUzs"), debtors: sum("debtors") };
}

/** Offline guruhlar: kim to'lagan, kimning muddati keldi, kim qarzdor */
export function OfflineLedgerView({ q = "", onClearSearch }: { q?: string; onClearSearch?: () => void } = {}) {
  const qc = useQueryClient();
  const groups = useQuery({ queryKey: ["groups"], queryFn: api.groups });
  const active = groups.data?.filter((g) => g.isActive) ?? [];
  // ?group= : Yordamchidagi «Qarzdorlar ro'yxati» havolasi shu guruhni ochadi
  const [groupId, setGroupId] = useState(() => new URLSearchParams(window.location.search).get("group") ?? ALL);
  const [month, setMonth] = useState(currentMonth());
  const [paying, setPaying] = useState<OfflineLedgerRow | null>(null);
  const [pricing, setPricing] = useState<OfflineLedgerRow | null>(null);
  const [reminding, setReminding] = useState(false);
  const [filter, setFilter] = useState<Filter>("ALL");
  const all = groupId === ALL;
  const ids = all ? active.map((g) => g.id) : [groupId];
  const ledgers = useQueries({
    queries: ids.map((id) => ({ queryKey: ["offline-ledger", id, month], queryFn: () => api.offlineLedger(id, month), enabled: !!id })),
  });
  const loaded = ledgers.length > 0 && ledgers.every((q) => q.data);
  const data = ledgers.flatMap((q) => (q.data ? [q.data] : []));
  const merged = loaded ? mergeLedgers(data) : null;
  // Bitta guruh tanlanganda: uning narxi va eslatmasi; hammasi tanlansa — yig'indi
  const single = !all && data[0] ? data[0] : null;
  const refresh = () => qc.invalidateQueries({ queryKey: ["offline-ledger"] });
  if (groups.isPending) return <LogoLoader small className="py-24" />;
  if (!active.length)
    return (
      <Empty
        Icon={Users}
        title="Faol guruh yoʻq"
        hint="Guruhlarni Davomat boʻlimida yaratib, oʻquvchilarni qoʻshing. Guruhdagi oʻquvchiga ilova obunasiz ochiladi."
      />
    );
  const l = merged && {
    rows: merged.rows,
    totals: { receivedUzs: merged.receivedUzs, sumUzs: merged.sumUzs, debtors: merged.debtors },
    lastReminderAt: single?.lastReminderAt ?? null,
  };
  const isCurrent = month === currentMonth();
  const needle = q.trim().toLowerCase();
  const shown = FILTERS.find(([id]) => id === filter)?.[2];
  const rows = (l?.rows ?? []).filter((r) => (!shown || shown.includes(r.state)) && matches(q, r.name, r.username, r.phone));

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <select aria-label="Guruh" className="input w-auto min-w-[180px]" value={groupId} onChange={(e) => setGroupId(e.target.value)}>
          <option value={ALL}>Hamma guruh</option>
          {active.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name} ({g.studentCount})
            </option>
          ))}
        </select>
        <div className="flex items-center rounded-lg border border-line bg-surface">
          <button className="btn-ghost h-10 w-10 p-0" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Oldingi oy">
            <ChevronLeft size={18} />
          </button>
          <span className="w-32 text-center text-sm font-bold capitalize">{monthLabel(month)}</span>
          <button className="btn-ghost h-10 w-10 p-0" disabled={isCurrent} onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Keyingi oy">
            <ChevronRight size={18} />
          </button>
        </div>
        {single && <FeeEditor groupId={single.group.id} fee={single.group.ownFeeUzs} defaultFee={single.group.defaultFeeUzs} onSaved={refresh} />}
      </div>

      {!l ? (
        <Spinner className="text-ink-4" />
      ) : (
        <>
          <div className="mb-3 grid grid-cols-2 gap-2 sm:max-w-lg">
            <Stat label="Shu oyda qoʻlga tushdi" value={`${formatSum(l.totals.receivedUzs)} soʻm`} />
            <Stat label="Shu oy uchun toʻlangan" value={`${formatSum(l.totals.sumUzs)} soʻm`} />
          </div>
          <div className="no-scrollbar hscroll mb-3 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Holat boʻyicha">
            {FILTERS.map(([id, label, states]) => {
              const n = states ? l.rows.filter((r) => states.includes(r.state)).length : l.rows.length;
              return n || id === filter || id === "ALL" ? (
                <button
                  key={id}
                  aria-pressed={filter === id}
                  onClick={() => setFilter(id)}
                  className={`h-9 shrink-0 whitespace-nowrap rounded-full px-4 text-sm font-bold ${filter === id ? "bg-brand text-white" : "bg-surface-3 text-ink-2 hover:bg-surface-4"}`}
                >
                  {label} <span className="font-medium">{n}</span>
                </button>
              ) : null;
            })}
          </div>
          {filter !== "ALL" && <p className="mb-2 text-xs text-ink-3">{HINTS[filter]}</p>}
          {isCurrent && single && l.totals.debtors > 0 && (
            <div className="mb-3 flex flex-wrap items-center gap-3">
              <button className="btn-secondary" onClick={() => setReminding(true)}>
                <Bell size={16} /> Qarzdorlarga eslatma
              </button>
              {l.lastReminderAt && <span className="text-xs text-ink-3">Oxirgi marta: {fmtShortDateTime(l.lastReminderAt)}</span>}
            </div>
          )}
          {needle && (
            <p className="mb-2 text-xs text-ink-3">
              {rows.length} / {l.rows.length} ta oʻquvchi topildi
            </p>
          )}
          {!rows.length ? (
            <Empty
              title={needle ? "Oʻquvchi topilmadi" : shown ? "Bu holatda oʻquvchi yoʻq" : "Guruhda oʻquvchi yoʻq"}
              hint={
                needle ? `«${q.trim()}» soʻrovi boʻyicha hech qanday oʻquvchi topilmadi` : shown ? undefined : "Oʻquvchilar → Guruhlar boʻlimidan qoʻshing."
              }
              action={
                needle && onClearSearch ? (
                  <button className="btn-secondary btn-sm" onClick={onClearSearch}>
                    Qidiruvni tozalash
                  </button>
                ) : undefined
              }
            />
          ) : (
            <div className="card divide-y divide-line">
              {rows.map((r) => (
                <LedgerRow
                  key={r.studentId}
                  r={r}
                  groupName={all ? r.groupName : undefined}
                  month={month}
                  onPay={() => setPaying(r)}
                  onFee={() => setPricing(r)}
                  onChanged={refresh}
                />
              ))}
            </div>
          )}
        </>
      )}
      {paying && <PayDialog studentId={paying.studentId} onClose={() => setPaying(null)} onDone={refresh} />}
      {reminding && single && <RemindDialog groupId={groupId} onClose={() => setReminding(false)} />}
      {pricing && (single ?? data.find((x) => x.rows.some((r) => r.studentId === pricing.studentId))) && (
        <FeeDialog
          studentId={pricing.studentId}
          name={pricing.name}
          ownFeeUzs={pricing.ownFeeUzs}
          groupFeeUzs={(single ?? data.find((x) => x.rows.some((r) => r.studentId === pricing.studentId)))?.group.monthlyFeeUzs ?? null}
          onClose={() => setPricing(null)}
          onDone={refresh}
        />
      )}
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="card px-3 py-2">
      <p className="text-[12px] font-semibold text-ink-4">{label}</p>
      <p className="whitespace-nowrap text-lg font-bold text-ink">{value}</p>
    </div>
  );
}

/** Guruhga alohida narx (ixtiyoriy). Bo'sh bo'lsa Tariflardagi umumiy oylik narx ishlatiladi */
function FeeEditor({ groupId, fee, defaultFee, onSaved }: { groupId: string; fee: number | null; defaultFee: number | null; onSaved: () => void }) {
  const toast = useToast();
  const [v, setV] = useState(fee ? String(fee) : "");
  useEffect(() => {
    setV(fee ? String(fee) : "");
  }, [fee, groupId]);
  const save = useMutation({
    mutationFn: () => api.setGroupFee(groupId, v ? Number(v) : null),
    onSuccess: () => {
      toast("Oylik summa saqlandi");
      onSaved();
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  const changed = (fee ? String(fee) : "") !== v;
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <input
        className="input w-40"
        aria-label="Guruhning oylik toʻlovi (soʻm)"
        inputMode="numeric"
        placeholder={defaultFee ? `Umumiy: ${formatSum(defaultFee)}` : "Oylik summa"}
        title="Boʻsh qoldirilsa, Tariflardagi umumiy oylik narx olinadi"
        value={v}
        onChange={(e) => setV(e.target.value.replace(/\D/g, ""))}
      />
      <span className="text-sm text-ink-3">{v ? "soʻm/oy (shu guruh uchun)" : defaultFee ? "umumiy narx" : "soʻm/oy"}</span>
      {changed && (
        <button className="btn-primary btn-sm" disabled={save.isPending}>
          Saqlash
        </button>
      )}
    </form>
  );
}
