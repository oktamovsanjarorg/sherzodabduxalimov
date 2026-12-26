import { formatSum, type AdminPayment, revokedReason, type PaymentStatusName } from "@onatili/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageSquare, Phone, Receipt as ReceiptIcon, RotateCcw } from "lucide-react";
import { useState } from "react";
import { Badge, Empty } from "../ui";
import { LogoLoader } from "@onatili/ui/loader";
import { matches } from "../../lib/search";
import { api } from "../../lib/api";
import { fmtDate, fmtShortDateTime } from "../../lib/format";
import { Receipt } from "./Receipt";
import { RejectModal } from "./RejectModal";

const date = fmtDate;
const dateTime = fmtShortDateTime;

interface ListProps {
  status: Exclude<PaymentStatusName, "PENDING">;
  q: string;
  /** Tepada botdan kelgan cheklar koʻrinib turibdi: «Roʻyxat boʻsh» deyilmaydi */
  more: boolean;
  onClearSearch: () => void;
}

export function PaymentList({ status, q, more, onClearSearch }: ListProps) {
  const list = useQuery({ queryKey: ["payments", status], queryFn: () => api.payments(status) });
  if (list.isPending) return <LogoLoader small className="py-24" />;
  if (more && !list.data?.length) return null;
  if (!list.data?.length) return <Empty Icon={ReceiptIcon} title="Roʻyxat boʻsh" />;

  const needle = q.trim().toLowerCase();
  const filtered = list.data.filter((p) =>
    matches(
      q,
      p.student.name,
      p.student.username,
      p.student.phone,
      p.plan?.name,
      p.essay?.prompt,
      p.payerNote,
      p.reviewNote,
      p.reviewedBy,
      dateTime(p.createdAt),
      date(p.createdAt),
      p.amountUzs,
    ),
  );

  return (
    <>
      {needle && (
        <p className="mb-3 text-xs text-ink-3">
          {filtered.length} / {list.data.length} ta toʻlov topildi
        </p>
      )}
      {!filtered.length && more ? null : !filtered.length ? (
        <Empty
          title="Toʻlov topilmadi"
          hint={`«${q.trim()}» soʻrovi boʻyicha hech qanday toʻlov topilmadi`}
          action={
            <button className="btn-secondary btn-sm" onClick={onClearSearch}>
              Qidiruvni tozalash
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {filtered.map((p) => (
            <PaymentCard key={p.id} p={p} />
          ))}
        </div>
      )}
    </>
  );
}

/** Tarixdagi (tasdiqlangan yoki rad etilgan) toʻlov. Kutilayotganlari: PendingReceipts */
function PaymentCard({ p }: { p: AdminPayment }) {
  const qc = useQueryClient();
  const [revoking, setRevoking] = useState(false);
  const done = () => {
    qc.invalidateQueries({ queryKey: ["payments"] });
    qc.invalidateQueries({ queryKey: ["subscriptions"] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
    qc.invalidateQueries({ queryKey: ["offline-ledger"] });
    qc.invalidateQueries({ queryKey: ["month-income"] });
  };
  return (
    <div className="card p-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="break-words font-bold sm:truncate">{p.student.name}</p>
          <p className="flex flex-wrap gap-x-2 text-xs text-ink-3">
            {p.student.username && <span className="break-all">@{p.student.username}</span>}
            {p.student.phone && (
              <a href={`tel:${p.student.phone}`} className="inline-flex items-center gap-1 font-semibold text-brand">
                <Phone size={12} /> {p.student.phone}
              </a>
            )}
          </p>
        </div>
        <div className="min-w-0 max-w-[55%] shrink-0 text-right">
          <p className="whitespace-nowrap text-lg font-bold">{formatSum(p.amountUzs)} soʻm</p>
          <p className="truncate text-xs text-ink-3">
            {p.plan ? `${p.plan.name} · ${p.plan.durationDays} kun` : p.isGroupFee ? "Guruh toʻlovi" : `Esse tekshiruvi: ${p.essay?.prompt ?? ""}`}
          </p>
        </div>
      </div>

      {p.hasReceipt && (
        <div className="mt-3">
          <Receipt id={p.id} className="h-[186px] w-[136px]" />
        </div>
      )}
      {p.payerNote && (
        <p className="mt-2 flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2 text-sm">
          <MessageSquare size={15} className="mt-0.5 shrink-0 text-ink-4" /> {p.payerNote}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
        <span className="text-xs text-ink-4">{dateTime(p.createdAt)}</span>
        <span className="flex-1" />
        {p.status === "APPROVED" ? (
          <>
            <Badge tone="green">
              {p.hasReceipt ? "Tasdiqlangan" : (p.reviewNote ?? "Qoʻlda berilgan")}
              {p.subscription ? ` · ${date(p.subscription.endsAt)} gacha` : ""}
              {p.reviewedBy ? ` · ${p.reviewedBy}` : ""}
            </Badge>
            <button className="btn-ghost btn-sm text-red-600" onClick={() => setRevoking(true)}>
              <RotateCcw size={14} /> Bekor qilish
            </button>
          </>
        ) : (
          <Badge tone="red">{revokedReason(p) ? `Bekor qilingan: ${revokedReason(p)}` : `Rad etilgan: ${p.reviewNote}`}</Badge>
        )}
      </div>
      {revoking && <RejectModal p={p} revoke onClose={() => setRevoking(false)} onDone={done} />}
    </div>
  );
}
