import { currentMonth, monthLabel } from "@onatili/shared";
import { Button, IconButton, PageHead, Search, Segment } from "@onatili/ui";
import { ChevronLeft, ChevronRight, Gift } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { GrantModal } from "../components/payments/GrantModal";
import { PaymentList } from "../components/payments/PaymentCard";
import { PendingReceipts } from "../components/payments/PendingReceipts";
import { Subscribers } from "../components/payments/Subscribers";
import { OfflineLedgerView } from "./OfflineLedger";

// R-12: uch bo'lim. Kutilayotgan cheklar (guruh va online) har doim tepada; tarix (tasdiqlangan/rad etilgan) alohida
type Tab = "OFFLINE" | "SUBS" | "HISTORY";
const TABS: Tab[] = ["OFFLINE", "SUBS", "HISTORY"];
const SUB: Record<Exclude<Tab, "OFFLINE">, string> = { SUBS: "Ilova obunasini kartaga toʻlaganlar", HISTORY: "Tasdiqlangan va rad etilgan cheklar" };

const shiftMonth = (m: string, by: number) => {
  const d = new Date(`${m}-15T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + by);
  return d.toISOString().slice(0, 7);
};
const title = (m: string) => monthLabel(m).replace(/^./, (c) => c.toUpperCase());

export function PaymentsPage() {
  const [params, setParams] = useSearchParams();
  const raw = params.get("tab") ?? "";
  // Eski havolalar: ?tab=PENDING — guruhlar (cheklar ochiq), APPROVED/REJECTED — tarix
  const tab: Tab = TABS.includes(raw as Tab) ? (raw as Tab) : raw === "APPROVED" || raw === "REJECTED" ? "HISTORY" : "OFFLINE";
  const [month, setMonth] = useState(currentMonth());
  const [granting, setGranting] = useState(false);

  return (
    <div className="flex flex-col gap-3 font-ds text-ds-base text-ds-ink antialiased [font-variant-numeric:tabular-nums] md:gap-4">
      <PageHead
        title="Toʻlovlar"
        sub={tab === "OFFLINE" ? title(month) : SUB[tab]}
        right={tab === "OFFLINE" && <MonthNav month={month} onChange={setMonth} />}
      />
      <Segment
        label="Boʻlim"
        value={tab}
        onChange={(t) => setParams(t === "OFFLINE" ? {} : { tab: t }, { replace: true })}
        className="md:w-[420px] [&>button]:flex-auto max-[374px]:[&>button]:px-1 max-[374px]:[&>button]:text-[13px]"
        options={[
          { value: "OFFLINE", label: "Guruhlar" },
          { value: "SUBS", label: "Online obunalar" },
          { value: "HISTORY", label: "Cheklar tarixi" },
        ]}
      />
      {tab === "OFFLINE" ? (
        <OfflineLedgerView month={month} receiptsOpen={raw === "PENDING"} />
      ) : (
        <>
          <PendingReceipts />
          {tab === "SUBS" ? <SubsTab onGrant={() => setGranting(true)} /> : <HistoryTab rejected={raw === "REJECTED"} />}
        </>
      )}
      {granting && <GrantModal onClose={() => setGranting(false)} />}
    </div>
  );
}

function MonthNav({ month, onChange }: { month: string; onChange: (m: string) => void }) {
  return (
    <div className="flex gap-1.5">
      <IconButton fill label="Oldingi oy" className="!bg-ds-paper" onClick={() => onChange(shiftMonth(month, -1))}>
        <ChevronLeft size={20} aria-hidden="true" />
      </IconButton>
      {month !== currentMonth() && (
        <IconButton fill label="Keyingi oy" className="!bg-ds-paper" onClick={() => onChange(shiftMonth(month, 1))}>
          <ChevronRight size={20} aria-hidden="true" />
        </IconButton>
      )}
    </div>
  );
}

function SubsTab({ onGrant }: { onGrant: () => void }) {
  const [q, setQ] = useState("");
  return (
    <div>
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:justify-between">
        <Search label="Ism yoki telefon" className="sm:w-80" value={q} onChange={(e) => setQ(e.target.value)} />
        <Button size="sm" variant="sec" className="!bg-ds-paper" onClick={onGrant}>
          <Gift size={17} aria-hidden="true" /> Qoʻlda obuna berish
        </Button>
      </div>
      <Subscribers q={q} onClearSearch={() => setQ("")} />
    </div>
  );
}

function HistoryTab({ rejected }: { rejected: boolean }) {
  const [status, setStatus] = useState<"APPROVED" | "REJECTED">(rejected ? "REJECTED" : "APPROVED");
  const [q, setQ] = useState("");
  return (
    <div>
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <Search label="Ism, telefon yoki summa" className="sm:w-80" value={q} onChange={(e) => setQ(e.target.value)} />
        <Segment
          label="Holati"
          value={status}
          onChange={setStatus}
          className="sm:w-72"
          options={[
            { value: "APPROVED", label: "Tasdiqlangan" },
            { value: "REJECTED", label: "Rad etilgan" },
          ]}
        />
      </div>
      <PaymentList status={status} q={q} onClearSearch={() => setQ("")} />
    </div>
  );
}
