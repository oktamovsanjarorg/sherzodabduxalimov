import { canRemind, currentMonth, formatMoney, monthLabel } from "@onatili/shared";
import { Card, Chips, cx, Note, Search, Skeleton } from "@onatili/ui";
import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { FeeDialog } from "../components/payments/FeeDialog";
import { GroupTools } from "../components/payments/GroupTools";
import { FinishedRow, LedgerHead, LedgerRow } from "../components/payments/LedgerRow";
import { NotPaidSheet } from "../components/payments/NotPaidSheet";
import { PendingReceipts, usePendingReceipts } from "../components/payments/PendingReceipts";
import { ALL_GROUPS, useLedger, useLedgerRefresh, type LedgerItem } from "../components/payments/useLedger";
import { PayDialog } from "../components/PayDialog";
import { errMsg } from "../lib/api";
import { matches } from "../lib/search";

type Filter = "DEBTOR" | "PROMISED" | "FINISHED" | "ALL" | "PAID" | "WAITING" | "NO_START" | "FREE";
/** Birinchi toʻrttasi doim koʻrinadi, qolganlari oʻquvchisi boʻlsa */
const FILTERS: [Filter, string][] = [
  ["DEBTOR", "Qarzdor"],
  ["PROMISED", "Vaʼda bergan"],
  ["FINISHED", "Tugatgan"],
  ["ALL", "Hammasi"],
  ["PAID", "Toʻlagan"],
  ["WAITING", "Kutilmoqda"],
  ["NO_START", "Sanasi yoʻq"],
  ["FREE", "Bepul"],
];
const EMPTY: Record<Filter, string> = {
  DEBTOR: "Qarzdor yoʻq",
  PROMISED: "Toʻlashga vaʼda bergan oʻquvchi yoʻq",
  FINISHED: "Oʻqishni tugatgan oʻquvchi yoʻq",
  ALL: "Guruhda oʻquvchi yoʻq. «Oʻquvchilar» boʻlimidan qoʻshing",
  PAID: "Hali hech kim toʻlamagan",
  WAITING: "Muddati endi kelgan oʻquvchi yoʻq",
  NO_START: "Hammasining boshlagan sanasi bor",
  FREE: "Bepul oʻqiydigan oʻquvchi yoʻq",
};
const HINTS: Partial<Record<Filter, string>> = {
  WAITING: "Yangi yoki muddati endi tugaganlar: 5 kun muhlat bor, hali qarzdor emas.",
  NO_START: "Boshlagan sanasi yoʻq, qarzini hisoblab boʻlmaydi. Tugmadagi sana davomatdagi birinchi darsi.",
  FREE: "Oylik narxi 0: qarzdorlarga qoʻshilmaydi, eslatma bormaydi.",
};
type Dialog = { kind: "pay" | "notPaid" | "fee"; r: LedgerItem } | null;

/** Guruhlarning oylik toʻlovlari: qarzdorlar birinchi, vaʼda berganlar ular ostida, tugatganlar alohida filtrda */
export function OfflineLedgerView({ month, receiptsOpen }: { month: string; receiptsOpen: boolean }) {
  // ?group= : Yordamchidagi «Qarzdorlar ro'yxati» havolasi shu guruhni ochadi
  const [groupId, setGroupId] = useState(() => new URLSearchParams(window.location.search).get("group") ?? ALL_GROUPS);
  const [filter, setFilter] = useState<Filter>("DEBTOR");
  const [q, setQ] = useState("");
  const [showReceipts, setShowReceipts] = useState(receiptsOpen);
  const [dialog, setDialog] = useState<Dialog>(null);
  const refresh = useLedgerRefresh();
  const l = useLedger(groupId, month);
  const isCurrent = month === currentMonth();
  const all = l.ledger?.rows ?? [];
  const count = (f: Filter) => (f === "ALL" ? all.length : f === "FINISHED" ? l.finished.length : all.filter((r) => r.bucket === f).length);
  const receipts = <PendingReceipts className={showReceipts ? undefined : "lg:hidden"} />;

  if (l.error) return <Note tone="bad">{errMsg(l.error)}</Note>;
  if (!l.groupsPending && !l.active.length)
    return (
      <>
        <PendingReceipts />
        <Note>Faol guruh yoʻq. Guruhlarni «Davomat» boʻlimida yarating va oʻquvchilarni qoʻshing.</Note>
      </>
    );
  return (
    <>
      <Totals ledger={l.ledger} month={month} debtors={count("DEBTOR")} open={showReceipts} onReceipts={() => setShowReceipts((v) => !v)} />
      {receipts}
      <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between">
        <Chips
          label="Holat boʻyicha"
          value={filter}
          onChange={setFilter}
          className="-mx-4 px-4 lg:mx-0 lg:max-w-full lg:px-0"
          options={FILTERS.filter(([f], i) => i < 4 || f === filter || count(f) > 0).map(([value, label]) => ({ value, label, count: count(value) }))}
        />
        <div className="flex flex-wrap gap-2 lg:w-[380px] lg:flex-none">
          <Search label="Ism yoki telefon" className="min-w-0 flex-[99_1_172px]" value={q} onChange={(e) => setQ(e.target.value)} />
          <GroupSelect value={groupId} onChange={setGroupId} groups={l.active} />
        </div>
      </div>
      {l.single && <GroupTools ledger={l.single} remindable={isCurrent ? all.filter(canRemind).length : 0} onSaved={refresh} />}
      {HINTS[filter] && <p className="px-1 text-ds-sm text-ds-ink2">{HINTS[filter]}</p>}
      {!l.ledger ? (
        <Skeleton className="h-80 w-full" />
      ) : (
        <Lists l={l} filter={filter} q={q} month={month} isCurrent={isCurrent} open={setDialog} onChanged={refresh} />
      )}
      {dialog?.kind === "pay" && <PayDialog studentId={dialog.r.studentId} onClose={() => setDialog(null)} onDone={refresh} />}
      {dialog?.kind === "notPaid" && <NotPaidSheet r={dialog.r} onClose={() => setDialog(null)} onDone={refresh} />}
      {dialog?.kind === "fee" && (
        <FeeDialog
          studentId={dialog.r.studentId}
          name={dialog.r.name}
          ownFeeUzs={dialog.r.ownFeeUzs}
          groupFeeUzs={dialog.r.groupFeeUzs}
          onClose={() => setDialog(null)}
          onDone={refresh}
        />
      )}
    </>
  );
}

type Ledger = ReturnType<typeof useLedger>;

function Lists(p: { l: Ledger; filter: Filter; q: string; month: string; isCurrent: boolean; open: (d: Dialog) => void; onChanged: () => void }) {
  const { filter, q } = p;
  const found = (x: { name: string; username: string | null; phone: string | null }) => matches(q, x.name, x.username, x.phone);
  const rows = (p.l.ledger?.rows ?? []).filter(found);
  const list = (items: LedgerItem[]) =>
    items.map((r) => (
      <LedgerRow
        key={r.studentId}
        r={r}
        month={p.month}
        isCurrent={p.isCurrent}
        onPay={() => p.open({ kind: "pay", r })}
        onNotPaid={() => p.open({ kind: "notPaid", r })}
        onFee={() => p.open({ kind: "fee", r })}
        onChanged={p.onChanged}
      />
    ));
  const shown =
    filter === "FINISHED"
      ? p.l.finished.filter(found).map((s) => <FinishedRow key={s.studentId} s={s} onChanged={p.onChanged} />)
      : list(filter === "ALL" ? rows : rows.filter((r) => r.bucket === filter));
  const promised = filter === "DEBTOR" ? rows.filter((r) => r.bucket === "PROMISED") : [];
  return (
    <>
      <Card flush className="xl:pt-2.5">
        {shown.length > 0 ? (
          <>
            <LedgerHead />
            <ul>{shown}</ul>
          </>
        ) : (
          <p className="px-4 py-6 text-center text-ds-ink2 md:pb-8">{q.trim() ? `«${q.trim()}» boʻyicha oʻquvchi topilmadi` : EMPTY[filter]}</p>
        )}
      </Card>
      {promised.length > 0 && (
        <Card flush>
          <h2 className="px-4 pb-1 pt-3.5 text-ds-h2 font-[650] md:pb-2.5">Vaʼda berganlar</h2>
          <ul>{list(promised)}</ul>
        </Card>
      )}
    </>
  );
}

/** Eni tanlangan nomga qarab: roʻyxatdagi eng uzun nom «Hamma guruh»ni keyingi qatorga surmaydi */
function GroupSelect({ value, onChange, groups }: { value: string; onChange: (id: string) => void; groups: Ledger["active"] }) {
  return (
    <div className="relative flex h-11 max-w-full flex-auto items-center justify-between gap-2 rounded-ds-ctl bg-ds-paper px-3.5 text-[15px] focus-within:outline focus-within:outline-2 focus-within:outline-ds-brand-ink">
      <span aria-hidden="true" className="min-w-0 truncate">
        {groups.find((g) => g.id === value)?.name ?? "Hamma guruh"}
      </span>
      <ChevronDown size={17} aria-hidden="true" className="flex-none" />
      <select
        aria-label="Guruh"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="absolute inset-0 size-full cursor-pointer text-[16px] opacity-0"
      >
        <option value={ALL_GROUPS}>Hamma guruh</option>
        {groups.map((g) => (
          <option key={g.id} value={g.id}>
            {g.name}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Oyda tushgan pul; kompyuterda yonida qarzdorlar va kutayotgan cheklar soni (bosilsa cheklar ochiladi) */
function Totals(p: { ledger: Ledger["ledger"]; month: string; debtors: number; open: boolean; onReceipts: () => void }) {
  const waiting = usePendingReceipts().data?.length ?? 0;
  const name = monthLabel(p.month)
    .split(" ")[0]
    ?.replace(/^./, (c) => c.toUpperCase());
  const num = "font-ds-serif text-[24px] font-semibold leading-tight";
  if (!p.ledger) return <Skeleton className="h-[62px] w-full" />;
  const { receivedUzs, sumUzs } = p.ledger;
  return (
    <div className="grid gap-3 lg:grid-cols-3 lg:gap-4">
      <Card className="!py-3.5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 lg:flex-col">
          <span className="text-ds-sm text-ds-ink2">{name}da tushdi</span>
          <span className={cx("whitespace-nowrap", num)}>{formatMoney(receivedUzs)}</span>
        </div>
        {/* Ikkalasi bir xil boʻlsa bittasi yetadi: farqi oldindan yoki boshqa oy uchun toʻlanganda chiqadi */}
        {sumUzs !== receivedUzs && (
          <p className="mt-1 text-ds-sm text-ds-ink2">
            {name} uchun toʻlangani: {formatMoney(sumUzs)}
          </p>
        )}
      </Card>
      <Card className="hidden !py-3.5 lg:block">
        <p className="text-ds-sm text-ds-ink2">Qarzdorlar</p>
        <p className={cx(num, p.debtors > 0 && "text-ds-pen")}>{p.debtors} ta</p>
      </Card>
      <Card flush className="hidden lg:block">
        <button
          type="button"
          disabled={!waiting}
          aria-expanded={p.open}
          onClick={p.onReceipts}
          className="flex size-full items-center justify-between px-4 py-3.5 text-left"
        >
          <span>
            <span className="block text-ds-sm text-ds-ink2">Chek kutmoqda</span>
            <span className={cx("block", num)}>{waiting} ta</span>
          </span>
          {waiting > 0 && <ChevronDown size={20} aria-hidden="true" className={cx("text-ds-brand-ink transition-transform", p.open && "rotate-180")} />}
        </button>
      </Card>
    </div>
  );
}
