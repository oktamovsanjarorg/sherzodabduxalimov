import { formatDay, formatMoney, monthTitle, type StudentAppPayment, type StudentDetail, tashkentToday } from "@onatili/shared";
import { useState } from "react";
import { RejectModal } from "../payments/RejectModal";
import { Badge } from "../ui";

const day = (iso: string) => formatDay(tashkentToday(Date.parse(iso)));

function PayBadge({ p }: { p: StudentAppPayment }) {
  if (p.revoked) return <Badge tone="red">bekor qilingan</Badge>;
  if (p.status === "APPROVED") return <Badge tone="green">tasdiqlangan</Badge>;
  return p.status === "PENDING" ? <Badge tone="amber">kutilmoqda</Badge> : <Badge tone="red">rad etilgan</Badge>;
}

/** Ilovadagi toʻlovlar: chek va qoʻlda yozilgan obuna. Xato yozilgani shu yerning oʻzida bekor qilinadi, qatori tarixda qoladi */
export function AppPayments({ s, payments, onDone }: { s: Pick<StudentDetail, "name">; payments: StudentAppPayment[]; onDone: () => void }) {
  const [revoking, setRevoking] = useState<StudentAppPayment | null>(null);
  if (!payments.length) return null;
  return (
    <div>
      <p className="label">Ilovadagi toʻlovlar</p>
      <ul aria-label="Ilovadagi toʻlovlar" className="divide-y divide-line">
        {payments.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2.5 text-sm">
            <span className="min-w-0 flex-[1_1_150px]">
              <span className={`block break-words font-semibold ${p.revoked ? "text-ink-3 line-through" : ""}`}>{formatMoney(p.amountUzs)}</span>
              <span className="block break-words text-ink-3">
                {p.title}, {day(p.createdAt)}
              </span>
            </span>
            <PayBadge p={p} />
            {p.status === "APPROVED" && (
              <button className="btn-ghost btn-sm -my-1 -mr-2 ml-auto text-red-600" onClick={() => setRevoking(p)}>
                Bekor qilish
              </button>
            )}
          </li>
        ))}
      </ul>
      {revoking && (
        <RejectModal
          revoke
          p={{
            id: revoking.id,
            amountUzs: revoking.amountUzs,
            isGroupFee: revoking.kind === "GROUP",
            plan: revoking.kind === "PLAN" || null,
            student: { name: s.name },
          }}
          onClose={() => setRevoking(null)}
          onDone={onDone}
        />
      )}
    </div>
  );
}

/** Bekor qilingan oylik toʻlovlar: hech narsa izsiz yoʻqolmasin */
export function CancelledMonths({ list }: { list: NonNullable<StudentDetail["billing"]>["cancelledMonths"] }) {
  if (!list.length) return null;
  return (
    <div>
      <p className="label">Bekor qilingan oylik toʻlovlar</p>
      <ul className="text-sm text-ink-3">
        {list.map((c) => (
          <li key={c.at} className="break-words py-1">
            {monthTitle(c.month)} uchun {formatMoney(c.amountUzs)}, {day(c.at)} bekor qilingan
          </li>
        ))}
      </ul>
    </div>
  );
}
